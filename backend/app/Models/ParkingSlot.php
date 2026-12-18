<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class ParkingSlot extends Model
{
    protected $fillable = [
        'lot_id',
        'zone_id',
        'slot_code',
        'vehicle_type',
        'status',
        'manual_override',
        'sensor_occupied',
        'last_sensor_at',
    ];

    protected function casts(): array
    {
        return [
            'manual_override' => 'boolean',
            'sensor_occupied' => 'boolean',
            'last_sensor_at' => 'datetime',
        ];
    }

    public function lot(): BelongsTo
    {
        return $this->belongsTo(ParkingLot::class, 'lot_id');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(ParkingZone::class, 'zone_id');
    }

    public function device(): HasOne
    {
        return $this->hasOne(ParkingDevice::class, 'slot_id');
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class, 'slot_id');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(ParkingSession::class, 'slot_id');
    }
}
