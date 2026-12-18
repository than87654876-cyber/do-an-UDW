<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\ParkingSession;
use App\Models\ParkingSlot;
use Carbon\CarbonImmutable;

class SlotStateResolver
{
    /**
     * Resolve authoritative slot status combining manual override, active sessions,
     * active reservations, and IoT sensor telemetry (Spec Section 5 & 8).
     */
    public function resolveAndSave(ParkingSlot $slot): ParkingSlot
    {
        $slot->refresh();
        $slot->loadMissing('device');
        $previousStatus = $slot->status;

        if ($slot->status === 'maintenance' && $slot->manual_override) {
            return $slot;
        }

        if ($slot->manual_override && in_array($slot->status, ['occupied', 'available', 'maintenance'], true)) {
            return $slot;
        }

        $now = CarbonImmutable::now();

        // 1. Active parking session always means Occupied
        $hasActiveSession = ParkingSession::where('slot_id', $slot->id)
            ->whereIn('status', ['active', 'awaiting_payment'])
            ->exists();

        if ($hasActiveSession) {
            $slot->status = 'occupied';
            $slot->save();
            if ($previousStatus !== $slot->status) {
                AvailabilityService::touchLot($slot->lot_id);
            }
            return $slot;
        }

        // 2. Confirmed booking active around now means Reserved
        // Sensor must NEVER flip a Reserved slot back to Available just because no car has arrived yet.
        $hasActiveBooking = Booking::where('slot_id', $slot->id)
            ->where('status', 'confirmed')
            ->where('start_time', '<=', $now->addMinutes(15))
            ->where('end_time', '>=', $now)
            ->exists();

        if ($hasActiveBooking) {
            $slot->status = 'reserved';
            $slot->save();
            if ($previousStatus !== $slot->status) {
                AvailabilityService::touchLot($slot->lot_id);
            }
            return $slot;
        }

        // 3. Check IoT device health if attached
        $device = $slot->device;
        if ($device) {
            $timeout = max(10, (int) $device->heartbeat_timeout_sec);
            $isStale = !$device->last_seen_at || $device->last_seen_at->lt($now->subSeconds($timeout));

            if ($device->connection_status === 'offline' || $isStale) {
                $device->connection_status = 'offline';
                $device->save();

                $slot->status = 'unknown';
                $slot->save();
                if ($previousStatus !== $slot->status) {
                    AvailabilityService::touchLot($slot->lot_id);
                }
                return $slot;
            }

            if ($slot->sensor_occupied === true) {
                // Car detected by sensor without an active booking/session
                $slot->status = 'unregistered';
                $slot->save();
                if ($previousStatus !== $slot->status) {
                    AvailabilityService::touchLot($slot->lot_id);
                }
                return $slot;
            }

            if ($slot->sensor_occupied === false) {
                $slot->status = 'available';
                $slot->save();
                if ($previousStatus !== $slot->status) {
                    AvailabilityService::touchLot($slot->lot_id);
                }
                return $slot;
            }
        }

        // 4. Simulated slots (no physical ESP32 attached) default to available if not occupied/reserved
        if ($slot->sensor_occupied === true) {
            $slot->status = 'occupied';
        } elseif ($slot->status !== 'maintenance') {
            $slot->status = 'available';
        }
        $slot->save();
        if ($previousStatus !== $slot->status) {
            AvailabilityService::touchLot($slot->lot_id);
        }

        return $slot;
    }
}
