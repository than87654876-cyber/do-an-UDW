<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ParkingSession extends Model
{
    protected $fillable = [
        'booking_id',
        'user_id',
        'lot_id',
        'slot_id',
        'vehicle_id',
        'checked_in_by',
        'checked_out_by',
        'check_in_at',
        'check_out_at',
        'duration_minutes',
        'fee_amount',
        'status',
        'check_in_method',
        'check_out_method',
        'entry_gate_id',
        'exit_gate_id',
        'exception_reason',
    ];

    protected function casts(): array
    {
        return [
            'check_in_at' => 'datetime',
            'check_out_at' => 'datetime',
            'duration_minutes' => 'integer',
            'fee_amount' => 'integer',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function lot(): BelongsTo
    {
        return $this->belongsTo(ParkingLot::class, 'lot_id');
    }

    public function slot(): BelongsTo
    {
        return $this->belongsTo(ParkingSlot::class, 'slot_id');
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class, 'session_id');
    }
}
