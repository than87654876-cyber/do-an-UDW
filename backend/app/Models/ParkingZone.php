<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ParkingZone extends Model
{
    protected $fillable = ['lot_id', 'name', 'floor', 'vehicle_type', 'hourly_rate'];

    protected function casts(): array
    {
        return ['hourly_rate' => 'integer'];
    }

    public function lot(): BelongsTo
    {
        return $this->belongsTo(ParkingLot::class, 'lot_id');
    }

    public function slots(): HasMany
    {
        return $this->hasMany(ParkingSlot::class, 'zone_id');
    }
}
