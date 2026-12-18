<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class ParkingLot extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'owner_id',
        'code',
        'name',
        'address',
        'contact_phone',
        'latitude',
        'longitude',
        'open_time',
        'close_time',
        'motorbike_hourly_rate',
        'car_hourly_rate',
        'is_active',
        'status',
        'last_availability_at',
    ];

    protected function casts(): array
    {
        return [
            'latitude' => 'float',
            'longitude' => 'float',
            'motorbike_hourly_rate' => 'integer',
            'car_hourly_rate' => 'integer',
            'is_active' => 'boolean',
            'last_availability_at' => 'datetime',
        ];
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    public function zones(): HasMany
    {
        return $this->hasMany(ParkingZone::class, 'lot_id');
    }

    public function slots(): HasMany
    {
        return $this->hasMany(ParkingSlot::class, 'lot_id');
    }

    public function gates(): HasMany
    {
        return $this->hasMany(ParkingGate::class, 'parking_lot_id');
    }

    public function rates(): HasMany
    {
        return $this->hasMany(ParkingRate::class, 'parking_lot_id');
    }
}
