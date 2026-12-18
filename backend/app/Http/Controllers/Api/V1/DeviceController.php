<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\DeviceCommand;
use App\Models\ParkingDevice;
use App\Models\SensorLog;
use App\Services\AuditService;
use App\Services\SlotStateResolver;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DeviceController extends Controller
{
    public function __construct(private readonly SlotStateResolver $resolver) {}

    public function index(): JsonResponse
    {
        $devices = ParkingDevice::with(['slot.lot', 'slot.zone'])->orderBy('id')->get();
        return response()->json(['data' => $devices]);
    }

    public function logs(ParkingDevice $device): JsonResponse
    {
        $logs = $device->sensorLogs()->latest()->limit(50)->get();
        return response()->json(['data' => $logs]);
    }

    public function ingest(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'device_uid' => ['required', 'string', 'max:64'],
            'slot_code' => ['nullable', 'string', 'max:24'],
            'distance_cm' => ['nullable', 'numeric'],
            'is_occupied' => ['required', 'boolean'],
            'samples' => ['nullable', 'integer', 'min:1'],
            'stable_count' => ['nullable', 'integer', 'min:1'],
            'heartbeat' => ['nullable', 'boolean'],
            'rssi' => ['nullable', 'integer'],
            'seq' => ['nullable', 'integer', 'min:0'],
            'measured_at' => ['nullable', 'date'],
        ]);

        $token = (string) $request->header('X-Device-Token', $request->input('device_token', ''));
        $device = ParkingDevice::with('slot')->where('device_uid', $validated['device_uid'])->first();

        if (!$device || $token === '' || !hash_equals($device->api_token_hash, hash('sha256', $token))) {
            return response()->json(['message' => 'Thiết bị không hợp lệ hoặc sai token xác thực.'], 401);
        }

        // Device cannot update a slot it is not assigned to (Spec Section 12)
        if ($device->slot && isset($validated['slot_code']) && strtoupper($validated['slot_code']) !== $device->slot->slot_code) {
            return response()->json(['message' => 'Thiết bị không có quyền cập nhật vị trí này.'], 403);
        }

        // Ignore duplicate or out-of-order messages when seq is provided
        $seq = $validated['seq'] ?? null;
        if ($seq !== null && $seq > 0 && $seq <= $device->last_seq && !($validated['heartbeat'] ?? false)) {
            return response()->json([
                'message' => 'Bỏ qua bản tin cảm biến trùng lặp/cũ.',
                'data' => ['ignored' => true, 'slot_status' => $device->slot?->status],
            ]);
        }

        $now = CarbonImmutable::now();
        $measuredAt = isset($validated['measured_at'])
            ? CarbonImmutable::parse($validated['measured_at'])
            : $now;

        if ($measuredAt->lt($now->subMinutes(5))) {
            return response()->json(['message' => 'Dữ liệu cảm biến quá cũ.'], 422);
        }

        $log = SensorLog::create([
            'device_id' => $device->id,
            'slot_id' => $device->slot_id,
            'distance_cm' => $validated['distance_cm'] ?? null,
            'is_occupied' => (bool) $validated['is_occupied'],
            'samples' => $validated['samples'] ?? 5,
            'stable_count' => $validated['stable_count'] ?? 3,
            'is_heartbeat' => (bool) ($validated['heartbeat'] ?? false),
            'rssi' => $validated['rssi'] ?? null,
            'seq' => $seq,
            'measured_at' => $measuredAt,
        ]);

        $device->connection_status = 'online';
        $device->last_seen_at = $now;
        if ($seq !== null && $seq > $device->last_seq) {
            $device->last_seq = $seq;
        }
        $device->save();

        $slotStatus = null;
        if ($device->slot) {
            $device->slot->sensor_occupied = (bool) $validated['is_occupied'];
            $device->slot->last_sensor_at = $now;
            $device->slot->save();

            $resolved = $this->resolver->resolveAndSave($device->slot);
            $slotStatus = $resolved->status;
        }

        return response()->json([
            'message' => 'Đã ghi nhận dữ liệu cảm biến.',
            'data' => [
                'log_id' => $log->id,
                'device_uid' => $device->device_uid,
                'connection_status' => $device->connection_status,
                'slot_status' => $slotStatus,
            ],
        ]);
    }

    public function heartbeatCheck(Request $request): JsonResponse
    {
        $now = CarbonImmutable::now();
        $devices = ParkingDevice::with('slot')->get();
        $offlineCount = 0;

        foreach ($devices as $device) {
            $timeout = max(10, (int) $device->heartbeat_timeout_sec);
            $isStale = !$device->last_seen_at || $device->last_seen_at->lt($now->subSeconds($timeout));

            if ($isStale) {
                $device->connection_status = 'offline';
                $device->save();
                $offlineCount++;

                if ($device->slot) {
                    $this->resolver->resolveAndSave($device->slot);
                }
            }
        }

        return response()->json([
            'message' => 'Đã kiểm tra heartbeat thiết bị.',
            'data' => [
                'checked' => $devices->count(),
                'offline_count' => $offlineCount,
            ],
        ]);
    }

    public function simulateOffline(Request $request, ParkingDevice $device): JsonResponse
    {
        $device->connection_status = 'offline';
        $device->last_seen_at = CarbonImmutable::now()->subMinutes(5);
        $device->save();

        if ($device->slot) {
            $device->slot->manual_override = false;
            $device->slot->save();
            $this->resolver->resolveAndSave($device->slot);
        }

        AuditService::log($request->user()->id, 'device.simulate_offline', 'parking_device', $device->id);

        return response()->json([
            'message' => "Thiết bị {$device->device_uid} đã chuyển sang mất kết nối -> Vị trí chuyển Unknown.",
            'data' => $device->fresh('slot'),
        ]);
    }

    public function sendCommand(Request $request, ParkingDevice $device): JsonResponse
    {
        $validated = $request->validate([
            'command' => ['required', 'in:ping,set_threshold,calibrate,reboot'],
            'threshold_cm' => ['nullable', 'numeric', 'min:3', 'max:300'],
        ]);

        if (isset($validated['threshold_cm'])) {
            $device->threshold_cm = (float) $validated['threshold_cm'];
            $device->save();
        }

        $cmd = DeviceCommand::create([
            'device_id' => $device->id,
            'command' => $validated['command'],
            'payload' => [
                'command' => $validated['command'],
                'threshold_cm' => $validated['threshold_cm'] ?? $device->threshold_cm,
                'slot_code' => $device->slot?->slot_code,
            ],
            'status' => 'pending',
        ]);

        AuditService::log($request->user()->id, 'device.command', 'parking_device', $device->id, [
            'command' => $validated['command'],
        ]);

        return response()->json(['data' => $cmd], 201);
    }

    public function pendingCommands(): JsonResponse
    {
        $commands = DeviceCommand::with('device')
            ->where('status', 'pending')
            ->orderBy('id')
            ->limit(20)
            ->get();

        $formatted = $commands->map(function (DeviceCommand $cmd) {
            $cmd->status = 'sent';
            $cmd->sent_at = CarbonImmutable::now();
            $cmd->save();
            return [
                'id' => $cmd->id,
                'device_uid' => $cmd->device?->device_uid,
                'command' => $cmd->command,
                'payload' => $cmd->payload,
            ];
        });

        return response()->json(['data' => $formatted]);
    }
}
