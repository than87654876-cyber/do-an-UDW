<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SensorLog extends Model
{
    protected $fillable = [
        'device_id',
        'slot_id',
        'distance_cm',
        'is_occupied',
        'samples',
        'stable_count',
        'is_heartbeat',
        'rssi',
        'seq',
        'measured_at',
    ];

    protected function casts(): array
    {
        return [
            'distance_cm' => 'float',
            'is_occupied' => 'boolean',
            'is_heartbeat' => 'boolean',
            'measured_at' => 'datetime',
        ];
    }

    public function device(): BelongsTo
    {
        return $this->belongsTo(ParkingDevice::class, 'device_id');
    }

    public function slot(): BelongsTo
    {
        return $this->belongsTo(ParkingSlot::class, 'slot_id');
    }
}
