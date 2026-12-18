<?php

namespace App\Services;

use App\Models\ParkingLot;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;

class AvailabilityService
{
    public static function touchLot(int $lotId): void
    {
        $now = CarbonImmutable::now();
        ParkingLot::where('id', $lotId)->update(['last_availability_at' => $now]);
        Cache::increment('parkingo_availability_version');
    }

    public static function getStreamVersion(): int
    {
        return (int) Cache::get('parkingo_availability_version', 1);
    }

    /**
     * Compute availability summary per vehicle type, freshness status, and 4-color marker indicator.
     */
    public function summarizeLot(ParkingLot $lot, ?string $vehicleType = null): array
    {
        $lot->loadMissing(['zones.slots.device']);
        $slots = $lot->zones->flatMap->slots;

        $byType = [];
        foreach (['motorbike', 'car'] as $type) {
            $typeSlots = $slots->where('vehicle_type', $type);
            $total = $typeSlots->count();
            $occupied = $typeSlots->whereIn('status', ['occupied', 'unregistered'])->count();
            $reserved = $typeSlots->where('status', 'reserved')->count();
            $maintenance = $typeSlots->where('status', 'maintenance')->count();
            $unknown = $typeSlots->where('status', 'unknown')->count();
            $available = max(0, $total - $occupied - $reserved - $maintenance - $unknown);

            $byType[$type] = [
                'total_capacity' => $total,
                'occupied_count' => $occupied,
                'reserved_count' => $reserved,
                'maintenance_count' => $maintenance,
                'unknown_count' => $unknown,
                'available_count' => $available,
            ];
        }

        $filtered = $vehicleType ? $slots->where('vehicle_type', $vehicleType) : $slots;
        $totalSlots = $filtered->count();
        $occupiedCount = $filtered->whereIn('status', ['occupied', 'unregistered'])->count();
        $reservedCount = $filtered->where('status', 'reserved')->count();
        $maintenanceCount = $filtered->where('status', 'maintenance')->count();
        $unknownCount = $filtered->where('status', 'unknown')->count();
        $availableCount = max(0, $totalSlots - $occupiedCount - $reservedCount - $maintenanceCount - $unknownCount);

        $lastUpdated = $lot->last_availability_at ?? $lot->updated_at;
        foreach ($slots as $s) {
            if ($s->last_sensor_at && (!$lastUpdated || $s->last_sensor_at->gt($lastUpdated))) {
                $lastUpdated = $s->last_sensor_at;
            } elseif ($s->updated_at && (!$lastUpdated || $s->updated_at->gt($lastUpdated))) {
                $lastUpdated = $s->updated_at;
            }
        }

        $now = CarbonImmutable::now();
        $ageSeconds = $lastUpdated ? max(0, (int) $lastUpdated->diffInSeconds($now)) : null;

        if ($lot->status !== 'approved' || !$lot->is_active || $ageSeconds === null || ($totalSlots > 0 && $unknownCount === $totalSlots)) {
            $freshnessLevel = 'unknown';
        } elseif ($ageSeconds < 30) {
            $freshnessLevel = 'fresh';
        } elseif ($ageSeconds <= 120) {
            $freshnessLevel = 'aging';
        } else {
            $freshnessLevel = 'stale';
        }

        // 4-color marker indicator (Spec Section 8)
        if ($lot->status !== 'approved' || !$lot->is_active || ($totalSlots > 0 && $unknownCount === $totalSlots)) {
            $markerColor = 'gray';
        } elseif ($availableCount === 0) {
            $markerColor = 'red';
        } elseif ($availableCount <= 2 || ($totalSlots > 0 && ($availableCount / $totalSlots) <= 0.25)) {
            $markerColor = 'amber';
        } else {
            $markerColor = 'green';
        }

        return [
            'available_count' => $availableCount,
            'total_slots' => $totalSlots,
            'occupied_count' => $occupiedCount,
            'reserved_count' => $reservedCount,
            'maintenance_count' => $maintenanceCount,
            'unknown_count' => $unknownCount,
            'availability_by_type' => $byType,
            'last_updated_at' => $lastUpdated?->toIso8601String(),
            'age_seconds' => $ageSeconds,
            'freshness_level' => $freshnessLevel,
            'marker_color' => $markerColor,
        ];
    }
}
