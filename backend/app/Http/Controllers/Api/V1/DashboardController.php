<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\ParkingDevice;
use App\Models\ParkingLot;
use App\Models\ParkingSession;
use App\Models\ParkingSlot;
use App\Models\Payment;
use App\Models\SensorLog;
use App\Models\UserNotification;
use App\Services\AvailabilityService;
use App\Services\SlotStateResolver;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DashboardController extends Controller
{
    public function __construct(
        private readonly SlotStateResolver $resolver,
        private readonly AvailabilityService $availability
    ) {}

    public function overview(): JsonResponse
    {
        $slots = ParkingSlot::with('device')->get();
        foreach ($slots as $slot) {
            $this->resolver->resolveAndSave($slot);
        }
        $slots = ParkingSlot::all();

        $breakdown = [
            'available' => $slots->where('status', 'available')->count(),
            'reserved' => $slots->where('status', 'reserved')->count(),
            'occupied' => $slots->where('status', 'occupied')->count(),
            'maintenance' => $slots->where('status', 'maintenance')->count(),
            'unknown' => $slots->where('status', 'unknown')->count(),
            'unregistered' => $slots->where('status', 'unregistered')->count(),
        ];

        $todayStart = CarbonImmutable::today();
        $todayRevenue = (int) Payment::where('status', 'paid')
            ->where('paid_at', '>=', $todayStart)
            ->sum('amount');
        $totalRevenue = (int) Payment::where('status', 'paid')->sum('amount');

        $devices = ParkingDevice::all();

        return response()->json([
            'data' => [
                'total_lots' => ParkingLot::where('is_active', true)->where('status', 'approved')->count(),
                'pending_lots' => ParkingLot::where('status', 'pending')->count(),
                'total_slots' => $slots->count(),
                'slot_breakdown' => $breakdown,
                'active_sessions_count' => ParkingSession::whereIn('status', ['active', 'awaiting_payment'])->count(),
                'active_bookings_count' => Booking::where('status', 'confirmed')->count(),
                'today_revenue' => $todayRevenue,
                'total_revenue' => $totalRevenue,
                'online_devices_count' => $devices->where('connection_status', 'online')->count(),
                'offline_devices_count' => $devices->where('connection_status', 'offline')->count(),
                'recent_sessions' => ParkingSession::with(['lot', 'slot', 'vehicle', 'user'])
                    ->latest()
                    ->limit(8)
                    ->get(),
                'recent_sensor_logs' => SensorLog::with(['device', 'slot'])
                    ->latest()
                    ->limit(10)
                    ->get()
                    ->map(fn (SensorLog $l) => [
                        ...$l->toArray(),
                        'device_uid' => $l->device?->device_uid,
                    ]),
            ],
        ]);
    }

    public function notifications(Request $request): JsonResponse
    {
        $items = UserNotification::where('user_id', $request->user()->id)
            ->latest()
            ->limit(30)
            ->get();

        return response()->json(['data' => $items]);
    }

    public function markNotificationRead(Request $request, UserNotification $notification): JsonResponse
    {
        if ($notification->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }
        $notification->is_read = true;
        $notification->save();
        return response()->json(['data' => $notification]);
    }

    public function auditLogs(): JsonResponse
    {
        $logs = AuditLog::with('user')->latest()->limit(50)->get();
        return response()->json(['data' => $logs]);
    }

    /**
     * Non-blocking SSE stream pushing ParkingAvailabilityUpdated events (Spec Section 6 & 9).
     * Emits snapshot + `retry: 2500` and closes immediately so single-threaded `php artisan serve`
     * on Windows is never blocked while standard browser EventSource auto-reconnects smoothly.
     */
    public function streamSlots(Request $request): StreamedResponse
    {
        $lotId = $request->query('lot_id');
        $currentVersion = AvailabilityService::getStreamVersion();

        $lotsQuery = ParkingLot::with(['zones.slots.device'])
            ->where('is_active', true)
            ->where('status', 'approved');
        if ($lotId) {
            $lotsQuery->where('id', $lotId);
        }

        $lotsPayload = $lotsQuery->get()->map(function (ParkingLot $lot) {
            foreach ($lot->zones as $z) {
                foreach ($z->slots as $slot) {
                    $this->resolver->resolveAndSave($slot);
                }
            }
            return [
                'id' => $lot->id,
                'code' => $lot->code,
                'status' => $lot->status,
                ...$this->availability->summarizeLot($lot),
            ];
        });

        return response()->stream(function () use ($currentVersion, $lotsPayload) {
            echo "retry: 2500\n";
            echo "event: availability\n";
            echo 'data: ' . json_encode([
                'event' => 'ParkingAvailabilityUpdated',
                'version' => $currentVersion,
                'emitted_at' => CarbonImmutable::now()->toIso8601String(),
                'lots' => $lotsPayload,
            ]) . "\n\n";
            @ob_flush();
            @flush();
        }, 200, [
            'Content-Type' => 'text/event-stream',
            'Cache-Control' => 'no-cache',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
