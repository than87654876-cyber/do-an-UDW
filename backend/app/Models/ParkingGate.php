<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ParkingGate extends Model
{
    protected $fillable = [
        'parking_lot_id',
        'gate_code',
        'gate_name',
        'gate_type',
        'qr_token_hash',
        'status',
    ];

    protected $hidden = ['qr_token_hash'];

    public function lot(): BelongsTo
    {
        return $this->belongsTo(ParkingLot::class, 'parking_lot_id');
    }
}
