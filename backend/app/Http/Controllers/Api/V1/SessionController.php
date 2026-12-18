<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\ParkingSession;
use App\Models\ParkingSlot;
use App\Services\AuditService;
use App\Services\SlotStateResolver;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SessionController extends Controller
{
    public function __construct(private readonly SlotStateResolver $resolver) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('roles');

        $query = ParkingSession::with(['lot', 'slot.zone', 'vehicle', 'user', 'payments'])
            ->latest();

        if (!$user->hasRole('admin', 'owner', 'staff') || $request->boolean('mine')) {
            $query->where('user_id', $user->id);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        return response()->json(['data' => $query->get()]);
    }

    public function checkIn(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'qr_token' => ['required', 'string'],
            'lot_id' => ['nullable', 'integer'],
        ]);

        $staff = $request->user();
        $now = CarbonImmutable::now();

        $result = DB::transaction(function () use ($validated, $staff, $now) {
            $booking = Booking::where('qr_token', trim($validated['qr_token']))
                ->lockForUpdate()
                ->first();

            if (!$booking) {
                return ['error' => 'Mã QR không tồn tại trong hệ thống.', 'status' => 404];
            }

            if (isset($validated['lot_id']) && (int) $booking->lot_id !== (int) $validated['lot_id']) {
                return ['error' => 'Mã QR này thuộc về bãi xe khác.', 'status' => 422];
            }

            if ($booking->status !== 'confirmed') {
                return ['error' => "Đặt chỗ ở trạng thái '{$booking->status}', không thể check-in.", 'status' => 409];
            }

            if ($booking->qr_expires_at && $booking->qr_expires_at->lt($now)) {
                $booking->status = 'expired';
                $booking->save();
                return ['error' => 'Mã QR đặt chỗ đã hết hạn.', 'status' => 410];
            }

            $slot = ParkingSlot::where('id', $booking->slot_id)->lockForUpdate()->firstOrFail();

            $activeSessionExists = ParkingSession::where('slot_id', $slot->id)
                ->whereIn('status', ['active', 'awaiting_payment'])
                ->exists();

            if ($activeSessionExists) {
                return ['error' => 'Vị trí này hiện đang có phiên gửi xe khác chưa hoàn tất.', 'status' => 409];
            }

            $session = ParkingSession::create([
                'booking_id' => $booking->id,
                'user_id' => $booking->user_id,
                'lot_id' => $booking->lot_id,
                'slot_id' => $booking->slot_id,
                'vehicle_id' => $booking->vehicle_id,
                'checked_in_by' => $staff->id,
                'check_in_at' => $now,
                'fee_amount' => 0,
                'status' => 'active',
            ]);

            $booking->status = 'checked_in';
            $booking->save();

            $slot->manual_override = false;
            $slot->status = 'occupied';
            $slot->save();

            AuditService::log($staff->id, 'session.check_in', 'parking_session', $session->id, [
                'booking_code' => $booking->booking_code,
                'slot_code' => $slot->slot_code,
            ]);
            AuditService::notify(
                $booking->user_id,
                'Đã check-in vào bãi',
                "Xe của bạn đã vào vị trí {$slot->slot_code} lúc {$now->format('H:i')}.",
                'session'
            );

            return ['session' => $session->load(['lot', 'slot.zone', 'vehicle', 'user'])];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        return response()->json([
            'message' => 'Xác nhận xe vào bãi thành công.',
            'data' => $result['session'],
        ], 201);
    }

    public function checkOut(Request $request, ParkingSession $session): JsonResponse
    {
        $staff = $request->user();
        $now = CarbonImmutable::now();

        $result = DB::transaction(function () use ($session, $staff, $now) {
            $locked = ParkingSession::with(['slot.zone', 'lot', 'booking'])
                ->where('id', $session->id)
                ->lockForUpdate()
                ->firstOrFail();

            if ($locked->status !== 'active') {
                return ['error' => "Phiên gửi xe đang ở trạng thái '{$locked->status}'.", 'status' => 409];
            }

            $minutes = max(1, (int) $locked->check_in_at->diffInMinutes($now));
            $billableHours = max(1, (int) ceil($minutes / 60));

            $hourlyRate = $locked->slot?->zone?->hourly_rate
                ?? ($locked->vehicle?->vehicle_type === 'motorbike'
                    ? $locked->lot->motorbike_hourly_rate
                    : $locked->lot->car_hourly_rate);

            $fee = $billableHours * (int) $hourlyRate;

            $locked->checked_out_by = $staff->id;
            $locked->check_out_at = $now;
            $locked->duration_minutes = $minutes;
            $locked->fee_amount = $fee;
            $locked->status = $fee > 0 ? 'awaiting_payment' : 'paid';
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

            AuditService::log($staff->id, 'session.check_out', 'parking_session', $locked->id, [
                'duration_minutes' => $minutes,
                'fee_amount' => $fee,
            ]);
            AuditService::notify(
                $locked->user_id,
                'Đã check-out — Chờ thanh toán',
                "Thời gian gửi: {$minutes} phút. Phí gửi xe: " . number_format($fee) . 'đ.',
                'payment'
            );

            return ['session' => $locked->fresh(['lot', 'slot.zone', 'vehicle', 'user', 'payments'])];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        return response()->json([
            'message' => 'Xác nhận xe ra và tính phí thành công.',
            'data' => $result['session'],
        ]);
    }
}
