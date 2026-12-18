<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ParkingDevice extends Model
{
    protected $fillable = [
        'device_uid',
        'api_token_hash',
        'slot_id',
        'connection_status',
        'last_seen_at',
        'heartbeat_timeout_sec',
        'threshold_cm',
        'firmware_version',
        'last_seq',
    ];

    protected $hidden = ['api_token_hash'];

    protected function casts(): array
    {
        return [
            'last_seen_at' => 'datetime',
            'heartbeat_timeout_sec' => 'integer',
            'threshold_cm' => 'float',
            'last_seq' => 'integer',
        ];
    }

    public function slot(): BelongsTo
    {
        return $this->belongsTo(ParkingSlot::class, 'slot_id');
    }

    public function sensorLogs(): HasMany
    {
        return $this->hasMany(SensorLog::class, 'device_id');
    }

    public function commands(): HasMany
    {
        return $this->hasMany(DeviceCommand::class, 'device_id');
    }
}
