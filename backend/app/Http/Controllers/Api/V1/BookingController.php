<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\ParkingSession;
use App\Models\ParkingSlot;
use App\Models\Vehicle;
use App\Services\AuditService;
use App\Services\SlotStateResolver;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class BookingController extends Controller
{
    public function __construct(private readonly SlotStateResolver $resolver) {}

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('roles');

        $query = Booking::with(['lot', 'slot.zone', 'vehicle', 'user'])
            ->latest();

        if (!$user->hasRole('admin', 'owner', 'staff') || $request->boolean('mine')) {
            $query->where('user_id', $user->id);
        }

        return response()->json(['data' => $query->get()]);
    }

    public function show(Request $request, Booking $booking): JsonResponse
    {
        $user = $request->user();
        if ($booking->user_id !== $user->id && !$user->hasRole('admin', 'owner', 'staff')) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $booking->load(['lot', 'slot.zone', 'vehicle', 'user', 'session']);
        return response()->json(['data' => $booking]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'slot_id' => ['required', 'exists:parking_slots,id'],
            'vehicle_id' => ['required', 'exists:vehicles,id'],
            'start_time' => ['required', 'date'],
            'end_time' => ['required', 'date', 'after:start_time'],
        ]);

        $user = $request->user();
        $vehicle = Vehicle::where('user_id', $user->id)->find($validated['vehicle_id']);
        if (!$vehicle) {
            return response()->json(['message' => 'Phương tiện không thuộc tài khoản của bạn.'], 422);
        }

        $startTime = CarbonImmutable::parse($validated['start_time']);
        $endTime = CarbonImmutable::parse($validated['end_time']);

        if ($endTime->lt(CarbonImmutable::now())) {
            return response()->json(['message' => 'Thời gian kết thúc phải ở tương lai.'], 422);
        }

        $result = DB::transaction(function () use ($user, $vehicle, $validated, $startTime, $endTime) {
            $slot = ParkingSlot::where('id', $validated['slot_id'])->lockForUpdate()->firstOrFail();

            if ($slot->vehicle_type !== $vehicle->vehicle_type) {
                return ['error' => 'Loại phương tiện không phù hợp với vị trí đỗ này.', 'status' => 422];
            }

            if (in_array($slot->status, ['maintenance', 'unknown'], true)) {
                return ['error' => 'Vị trí hiện đang bảo trì hoặc mất tín hiệu cảm biến.', 'status' => 409];
            }

            // Check overlapping active bookings on the same slot (anti-double-booking)
            $overlap = Booking::where('slot_id', $slot->id)
                ->whereIn('status', ['pending', 'confirmed', 'checked_in'])
                ->where('start_time', '<', $endTime)
                ->where('end_time', '>', $startTime)
                ->lockForUpdate()
                ->exists();

            if ($overlap) {
                return ['error' => 'Vị trí này đã có người đặt trong khoảng thời gian bạn chọn.', 'status' => 409];
            }

            // Also reject immediate booking if an active parking session is currently occupying the slot
            $now = CarbonImmutable::now();
            if ($startTime->lte($now->addMinutes(15))) {
                $activeSession = ParkingSession::where('slot_id', $slot->id)
                    ->whereIn('status', ['active', 'awaiting_payment'])
                    ->exists();
                if ($activeSession || $slot->status === 'occupied' || $slot->status === 'unregistered') {
                    return ['error' => 'Vị trí hiện đang có xe đỗ.', 'status' => 409];
                }
            }

            $booking = Booking::create([
                'booking_code' => 'PK-' . strtoupper(Str::random(6)),
                'user_id' => $user->id,
                'lot_id' => $slot->lot_id,
                'slot_id' => $slot->id,
                'vehicle_id' => $vehicle->id,
                'start_time' => $startTime,
                'end_time' => $endTime,
                'status' => 'confirmed',
                'qr_token' => 'PKQR-' . strtoupper(Str::random(20)),
                'qr_expires_at' => $endTime->addMinutes(30),
            ]);

            $this->resolver->resolveAndSave($slot);

            AuditService::log($user->id, 'booking.create', 'booking', $booking->id, [
                'slot_id' => $slot->id,
                'booking_code' => $booking->booking_code,
            ]);
            AuditService::notify(
                $user->id,
                'Đặt chỗ thành công: ' . $booking->booking_code,
                "Bạn đã giữ chỗ {$slot->slot_code} từ {$startTime->format('H:i')} đến {$endTime->format('H:i')}.",
                'booking'
            );

            return ['booking' => $booking->load(['lot', 'slot.zone', 'vehicle'])];
        });

        if (isset($result['error'])) {
            return response()->json(['message' => $result['error']], $result['status']);
        }

        return response()->json([
            'message' => 'Đặt chỗ thành công.',
            'data' => $result['booking'],
        ], 201);
    }

    public function cancel(Request $request, Booking $booking): JsonResponse
    {
        $user = $request->user();
        if ($booking->user_id !== $user->id && !$user->hasRole('admin', 'owner', 'staff')) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        if (!in_array($booking->status, ['pending', 'confirmed'], true)) {
            return response()->json(['message' => 'Chỉ có thể hủy đặt chỗ chưa check-in.'], 422);
        }

        $booking->status = 'cancelled';
        $booking->save();

        if ($booking->slot) {
            $this->resolver->resolveAndSave($booking->slot);
        }

        AuditService::log($user->id, 'booking.cancel', 'booking', $booking->id);

        return response()->json([
            'message' => 'Đã hủy đặt chỗ.',
            'data' => $booking->fresh(['lot', 'slot.zone', 'vehicle']),
        ]);
    }

    public function qr(Request $request, Booking $booking): JsonResponse
    {
        $user = $request->user();
        if ($booking->user_id !== $user->id && !$user->hasRole('admin', 'owner', 'staff')) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        return response()->json([
            'data' => [
                'booking_id' => $booking->id,
                'booking_code' => $booking->booking_code,
                'qr_token' => $booking->qr_token,
                'qr_expires_at' => $booking->qr_expires_at,
                'status' => $booking->status,
            ],
        ]);
    }
}
