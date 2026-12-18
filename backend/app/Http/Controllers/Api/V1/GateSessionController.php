<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\ParkingGate;
use App\Models\ParkingLot;
use App\Models\ParkingRate;
use App\Models\ParkingSession;
use App\Models\ParkingSlot;
use App\Models\Vehicle;
use App\Services\AuditService;
use App\Services\AvailabilityService;
use App\Services\SlotStateResolver;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class GateSessionController extends Controller
{
    public function __construct(private readonly SlotStateResolver $resolver) {}

    private function resolveFeeForSession(ParkingSession $session, CarbonImmutable $until): array
    {
        $minutes = max(1, (int) $session->check_in_at->diffInMinutes($until));
        $billableHours = max(1, (int) ceil($minutes / 60));
        $vehicleType = $session->vehicle?->vehicle_type ?? $session->slot?->vehicle_type ?? 'car';

        $activeRate = ParkingRate::where('parking_lot_id', $session->lot_id)
            ->where('vehicle_type', $vehicleType)
            ->where('is_active', true)
            ->where(fn ($q) => $q->whereNull('effective_from')->orWhere('effective_from', '<=', $until))
            ->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $until))
            ->latest('id')
            ->first();

        $unitPrice = $activeRate?->price
            ?? $session->slot?->zone?->hourly_rate
            ?? ($vehicleType === 'motorbike' ? $session->lot->motorbike_hourly_rate : $session->lot->car_hourly_rate);

        $rule = $activeRate?->pricing_rule ?? 'hourly';
        $fee = match ($rule) {
            'flat' => (int) $unitPrice,
            'block_2h' => (int) ceil($billableHours / 2) * (int) $unitPrice,
            default => $billableHours * (int) $unitPrice,
        };

        return [
            'duration_minutes' => $minutes,
            'billable_hours' => $billableHours,
            'pricing_rule' => $rule,
            'unit_price' => (int) $unitPrice,
            'total_fee' => $fee,
        ];
    }

    public function listGatesAndRates(Request $request): JsonResponse
    {
        $lotId = $request->query('lot_id');
        $gatesQuery = ParkingGate::with('lot')->orderBy('id');
        $ratesQuery = ParkingRate::with('lot')->orderByDesc('id');

        if ($lotId) {
            $gatesQuery->where('parking_lot_id', $lotId);
            $ratesQuery->where('parking_lot_id', $lotId);
        }

        return response()->json([
            'data' => [
                'gates' => $gatesQuery->get(),
                'rates' => $ratesQuery->get(),
            ],
        ]);
    }

    public function createGate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'parking_lot_id' => ['required', 'exists:parking_lots,id'],
            'gate_code' => ['required', 'string', 'max:48', 'unique:parking_gates,gate_code'],
            'gate_name' => ['required', 'string', 'max:100'],
            'gate_type' => ['required', 'in:ENTRY,EXIT'],
        ]);

        $plainToken = 'PKGATE-' . strtoupper(Str::random(18));
        $gate = ParkingGate::create([
            'parking_lot_id' => $validated['parking_lot_id'],
            'gate_code' => strtoupper(trim($validated['gate_code'])),
            'gate_name' => $validated['gate_name'],
            'gate_type' => $validated['gate_type'],
            'qr_token_hash' => hash('sha256', $plainToken),
            'status' => 'active',
        ]);

        AuditService::log($request->user()->id, 'gate.create', 'parking_gate', $gate->id, [
            'gate_code' => $gate->gate_code,
            'gate_type' => $gate->gate_type,
        ]);

        return response()->json([
            'message' => 'Đã tạo cổng QR mới. Hãy in mã QR này gắn tại cổng.',
            'data' => [
                'gate' => $gate->load('lot'),
                'qr_token' => $plainToken,
            ],
        ], 201);
    }

    public function regenerateGateQr(Request $request, ParkingGate $gate): JsonResponse
    {
        $plainToken = 'PKGATE-' . strtoupper(Str::random(18));
        $gate->qr_token_hash = hash('sha256', $plainToken);
        $gate->save();

        AuditService::log($request->user()->id, 'gate.regenerate_qr', 'parking_gate', $gate->id);

        return response()->json([
            'message' => 'Đã cấp lại mã QR cổng mới (mã cũ đã vô hiệu).',
            'data' => [
                'gate' => $gate,
                'qr_token' => $plainToken,
            ],
        ]);
    }

    public function createRate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'parking_lot_id' => ['required', 'exists:parking_lots,id'],
            'vehicle_type' => ['required', 'in:motorbike,car'],
            'pricing_rule' => ['required', 'in:hourly,block_2h,flat'],
            'price' => ['required', 'integer', 'min:0'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date', 'after:effective_from'],
        ]);

        $rate = ParkingRate::create([
            ...$validated,
            'is_active' => true,
        ]);

        AuditService::log($request->user()->id, 'rate.create', 'parking_rate', $rate->id, $validated);

        return response()->json(['data' => $rate], 201);
    }

    public function scanGate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'qr_token' => ['required', 'string'],
        ]);

        $hash = hash('sha256', trim($validated['qr_token']));
        $gate = ParkingGate::with('lot')->where('qr_token_hash', $hash)->first();

        if (!$gate || $gate->status !== 'active') {
            return response()->json(['message' => 'Mã QR cổng không hợp lệ hoặc đã bị vô hiệu hóa.'], 404);
        }

        if (!$gate->lot || $gate->lot->status !== 'approved' || !$gate->lot->is_active) {
            return response()->json(['message' => 'Bãi xe hiện chưa hoạt động công khai.'], 409);
        }

        $activeSession = ParkingSession::with(['lot', 'slot', 'vehicle', 'payments'])
            ->where('user_id', $request->user()->id)
            ->whereIn('status', ['active', 'awaiting_payment', 'paid'])
            ->latest()
            ->first();

        return response()->json([
            'data' => [
                'gate' => $gate,
                'lot' => $gate->lot,
                'gate_type' => $gate->gate_type,
                'active_session' => $activeSession,
                'next_action' => $gate->gate_type === 'ENTRY' ? 'check_in' : 'check_out_preview',
            ],
        ]);
    }

    public function gateCheckIn(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'qr_token' => ['required', 'string'],
            'vehicle_id' => ['nullable', 'exists:vehicles,id'],
        ]);

        $user = $request->user();
        $hash = hash('sha256', trim($validated['qr_token']));
        $gate = ParkingGate::with('lot')->where('qr_token_hash', $hash)->first();

        if (!$gate || $gate->status !== 'active') {
            return response()->json(['message' => 'Mã QR cổng vào không hợp lệ.'], 404);
        }

        if ($gate->gate_type !== 'ENTRY') {
            return response()->json(['message' => 'Bạn đang quét nhầm QR cổng RA. Vui lòng quét QR cổng VÀO.'], 422);
        }

        if (!$gate->lot || $gate->lot->status !== 'approved' || !$gate->lot->is_active) {
            return response()->json(['message' => 'Bãi xe đang tạm ngưng nhận xe mới.'], 409);
        }

        $vehicle = isset($validated['vehicle_id'])
            ? Vehicle::where('user_id', $user->id)->find($validated['vehicle_id'])
            : $user->vehicles()->first();

        if (!$vehicle) {
            return response()->json(['message' => 'Vui lòng thêm phương tiện trước khi quét QR vào bãi.'], 422);
        }

        $now = CarbonImmutable::now();

        $result = DB::transaction(function () use ($user, $gate, $vehicle, $now) {
            // Spec Section 6 Rule 2: Prevent multiple Active sessions for same vehicle
            $existingActive = ParkingSession::where('vehicle_id', $vehicle->id)
                ->whereIn('status', ['active', 'awaiting_payment', 'paid'])
                ->lockForUpdate()
                ->exists();

            if ($existingActive) {
                return ['error' => 'Phương tiện này đang có lượt gửi xe chưa hoàn tất.', 'status' => 409];
            }

            // Link confirmed booking if user reserved a slot in this lot
            $booking = Booking::where('user_id', $user->id)
                ->where('lot_id', $gate->parking_lot_id)
                ->where('vehicle_id', $vehicle->id)
                ->where('status', 'confirmed')
                ->where('end_time', '>=', $now)
                ->lockForUpdate()
                ->first();

            if ($booking) {
                $slot = ParkingSlot::where('id', $booking->slot_id)->lockForUpdate()->firstOrFail();
                $booking->status = 'checked_in';
                $booking->save();
            } else {
                $slot = ParkingSlot::where('lot_id', $gate->parking_lot_id)
                    ->where('vehicle_type', $vehicle->vehicle_type)
                    ->where('status', 'available')
                    ->lockForUpdate()
                    ->first();

                if (!$slot) {
                    return ['error' => 'Bãi xe đã hết chỗ trống cho loại phương tiện của bạn.', 'status' => 409];
                }
            }

            $session = ParkingSession::create([
                'booking_id' => $booking?->id,
                'user_id' => $user->id,
                'lot_id' => $gate->parking_lot_id,
                'slot_id' => $slot->id,
                'vehicle_id' => $vehicle->id,
                'check_in_at' => $now,
                'fee_amount' => 0,
                'status' => 'active',
                'check_in_method' => 'qr_gate',
                'entry_gate_id' => $gate->id,
            ]);

            $slot->manual_override = false;
            $slot->status = 'occupied';
            $slot->save();

            AvailabilityService::touchLot($gate->parking_lot_id);
            AuditService::log($user->id, 'gate.check_in', 'parking_session', $session->id, [
                'gate_code' => $gate->gate_code,
                'slot_code' => $slot->slot_code,
            ]);
            AuditService::notify(
                $user->id,
                'Vào bãi thành công',
                "Đã ghi nhận xe {$vehicle->plate_number} vào {$gate->lot->name} (vị trí {$slot->slot_code}).",
                'session'
            );

            return ['session' => $session->load(['lot', 'slot.zone', 'vehicle'])];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        return response()->json([
            'message' => 'Vào bãi thành công.',
            'data' => $result['session'],
        ], 201);
    }

    public function currentSession(Request $request): JsonResponse
    {
        $session = ParkingSession::with(['lot', 'slot.zone', 'vehicle', 'payments'])
            ->where('user_id', $request->user()->id)
            ->whereIn('status', ['active', 'awaiting_payment', 'paid'])
            ->latest()
            ->first();

        if (!$session) {
            return response()->json(['data' => null]);
        }

        $preview = $this->resolveFeeForSession($session, CarbonImmutable::now());
        return response()->json([
            'data' => [
                ...$session->toArray(),
                'fee_preview' => $preview,
            ],
        ]);
    }

    public function checkOutPreview(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'qr_token' => ['required', 'string'],
            'session_id' => ['nullable', 'exists:parking_sessions,id'],
        ]);

        $user = $request->user();
        $hash = hash('sha256', trim($validated['qr_token']));
        $gate = ParkingGate::with('lot')->where('qr_token_hash', $hash)->first();

        if (!$gate || $gate->status !== 'active') {
            return response()->json(['message' => 'Mã QR cổng ra không hợp lệ.'], 404);
        }

        if ($gate->gate_type !== 'EXIT') {
            return response()->json(['message' => 'Bạn đang quét nhầm QR cổng VÀO. Vui lòng quét QR cổng RA.'], 422);
        }

        $query = ParkingSession::with(['lot', 'slot.zone', 'vehicle', 'payments'])
            ->where('user_id', $user->id)
            ->where('lot_id', $gate->parking_lot_id)
            ->whereIn('status', ['active', 'awaiting_payment', 'paid']);

        if (isset($validated['session_id'])) {
            $query->where('id', $validated['session_id']);
        }

        $session = $query->latest()->first();
        if (!$session) {
            return response()->json(['message' => 'Không tìm thấy lượt gửi xe đang hoạt động tại bãi này.'], 404);
        }

        $now = CarbonImmutable::now();
        $preview = $this->resolveFeeForSession($session, $now);

        if ($session->status === 'active') {
            $session->duration_minutes = $preview['duration_minutes'];
            $session->fee_amount = $preview['total_fee'];
            $session->status = 'awaiting_payment';
            $session->exit_gate_id = $gate->id;
            $session->save();
        }

        return response()->json([
            'data' => [
                'session' => $session->fresh(['lot', 'slot.zone', 'vehicle', 'payments']),
                'fee_preview' => $preview,
                'gate' => $gate,
            ],
        ]);
    }

    public function confirmExit(Request $request, ParkingSession $session): JsonResponse
    {
        $user = $request->user();
        if ($session->user_id !== $user->id && !$user->hasRole('admin', 'owner', 'staff')) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $now = CarbonImmutable::now();

        $result = DB::transaction(function () use ($session, $user, $now) {
            $locked = ParkingSession::with(['slot', 'booking', 'payments'])
                ->where('id', $session->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status === 'closed') {
                return ['session' => $locked, 'already_closed' => true];
            }

            // Spec Section 6 Rule 7: Never release slot when payment is Pending or Failed
            $hasVerifiedPayment = $locked->status === 'paid'
                || $locked->payments()->where('status', 'paid')->exists()
                || $locked->fee_amount === 0;

            if (!$hasVerifiedPayment || $locked->status !== 'paid') {
                return ['error' => 'Giao dịch chưa được xác nhận thanh toán thành công. Chưa thể rời bãi.', 'status' => 409];
            }

            $locked->check_out_at = $locked->check_out_at ?? $now;
            $locked->duration_minutes = $locked->duration_minutes ?? max(1, (int) $locked->check_in_at->diffInMinutes($now));
            $locked->check_out_method = $locked->check_out_method ?? 'qr_gate';
            $locked->status = 'closed';
            $locked->save();

            if ($locked->booking) {
                $locked->booking->status = 'completed';
                $locked->booking->save();
            }

            if ($locked->slot) {
                $locked->slot->manual_override = false;
                $locked->slot->sensor_occupied = false;
                $locked->slot->save();
                $this->resolver->resolveAndSave($locked->slot);
            }

            AvailabilityService::touchLot($locked->lot_id);
            AuditService::log($user->id, 'gate.confirm_exit', 'parking_session', $locked->id, [
                'slot_id' => $locked->slot_id,
            ]);
            AuditService::notify(
                $locked->user_id,
                'Hoàn tất lượt gửi xe',
                "Cảm ơn bạn đã sử dụng PARKINGO. Lượt gửi #{$locked->id} đã hoàn tất.",
                'session'
            );

            return ['session' => $locked->fresh(['lot', 'slot.zone', 'vehicle', 'payments']), 'already_closed' => false];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        return response()->json([
            'message' => 'Hoàn tất lượt gửi xe và đã giải phóng chỗ đỗ.',
            'data' => $result['session'],
        ]);
    }

    /**
     * Staff exception & walk-in handling (Spec Section 6 Rule 9 & Section 8).
     */
    public function manualCheck(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'action' => ['required', 'in:walk_in_entry,manual_exit,mark_exception'],
            'reason' => ['required', 'string', 'min:3', 'max:255'],
            'lot_id' => ['required_if:action,walk_in_entry', 'exists:parking_lots,id'],
            'slot_id' => ['nullable', 'exists:parking_slots,id'],
            'plate_number' => ['required_if:action,walk_in_entry', 'string', 'max:32'],
            'vehicle_type' => ['required_if:action,walk_in_entry', 'in:motorbike,car'],
            'session_id' => ['required_if:action,manual_exit,mark_exception', 'exists:parking_sessions,id'],
        ]);

        $staff = $request->user();
        $now = CarbonImmutable::now();

        $result = DB::transaction(function () use ($validated, $staff, $now) {
            if ($validated['action'] === 'walk_in_entry') {
                $lot = ParkingLot::findOrFail($validated['lot_id']);
                $slotQuery = ParkingSlot::where('lot_id', $lot->id)
                    ->where('vehicle_type', $validated['vehicle_type'])
                    ->where('status', 'available');

                if (isset($validated['slot_id'])) {
                    $slotQuery->where('id', $validated['slot_id']);
                }
                $slot = $slotQuery->lockForUpdate()->first();

                if (!$slot) {
                    return ['error' => 'Không còn vị trí trống phù hợp trong bãi.', 'status' => 409];
                }

                $plate = strtoupper(trim($validated['plate_number']));
                $vehicle = Vehicle::firstOrCreate(
                    ['user_id' => $staff->id, 'plate_number' => $plate],
                    ['vehicle_type' => $validated['vehicle_type'], 'description' => 'Khách vãng lai']
                );

                $session = ParkingSession::create([
                    'user_id' => $staff->id,
                    'lot_id' => $lot->id,
                    'slot_id' => $slot->id,
                    'vehicle_id' => $vehicle->id,
                    'checked_in_by' => $staff->id,
                    'check_in_at' => $now,
                    'fee_amount' => 0,
                    'status' => 'active',
                    'check_in_method' => 'manual',
                    'exception_reason' => $validated['reason'],
                ]);

                $slot->manual_override = false;
                $slot->status = 'occupied';
                $slot->save();
                AvailabilityService::touchLot($lot->id);

                AuditService::log($staff->id, 'staff.manual_walk_in', 'parking_session', $session->id, [
                    'plate_number' => $plate,
                    'slot_code' => $slot->slot_code,
                    'reason' => $validated['reason'],
                ]);

                return ['session' => $session->load(['lot', 'slot.zone', 'vehicle', 'user'])];
            }

            $session = ParkingSession::with(['lot', 'slot.zone', 'vehicle'])
                ->where('id', $validated['session_id'])
                ->lockForUpdate()
                ->firstOrFail();

            if ($validated['action'] === 'mark_exception') {
                $session->exception_reason = $validated['reason'];
                $session->save();

                AuditService::log($staff->id, 'staff.mark_exception', 'parking_session', $session->id, [
                    'reason' => $validated['reason'],
                ]);

                return ['session' => $session];
            }

            // manual_exit: force calculate fee and complete/release slot with audit reason
            $preview = $this->resolveFeeForSession($session, $now);
            $session->checked_out_by = $staff->id;
            $session->check_out_at = $now;
            $session->duration_minutes = $preview['duration_minutes'];
            $session->fee_amount = $preview['total_fee'];
            $session->check_out_method = 'manual';
            $session->exception_reason = $validated['reason'];
            $session->status = 'closed';
            $session->save();

            if ($session->slot) {
                $session->slot->manual_override = false;
                $session->slot->sensor_occupied = false;
                $session->slot->save();
                $this->resolver->resolveAndSave($session->slot);
            }
            AvailabilityService::touchLot($session->lot_id);

            AuditService::log($staff->id, 'staff.manual_exit', 'parking_session', $session->id, [
                'fee_amount' => $session->fee_amount,
                'reason' => $validated['reason'],
            ]);

            return ['session' => $session->fresh(['lot', 'slot.zone', 'vehicle', 'user'])];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        return response()->json([
            'message' => 'Đã xử lý thao tác thủ công và ghi nhật ký.',
            'data' => $result['session'],
        ]);
    }
}
