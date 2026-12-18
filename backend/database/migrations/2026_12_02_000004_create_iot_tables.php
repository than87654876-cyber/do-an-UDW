<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('parking_devices', function (Blueprint $table) {
            $table->id();
            $table->string('device_uid', 64)->unique();
            $table->string('api_token_hash', 128);
            $table->foreignId('slot_id')->nullable()->unique()->constrained('parking_slots')->nullOnDelete();
            $table->string('connection_status', 24)->default('offline'); // online | offline
            $table->timestamp('last_seen_at')->nullable();
            $table->unsignedInteger('heartbeat_timeout_sec')->default(30);
            $table->float('threshold_cm')->default(15.0);
            $table->string('firmware_version', 32)->default('1.0.0');
            $table->unsignedBigInteger('last_seq')->default(0);
            $table->timestamps();
        });

        Schema::create('sensor_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->constrained('parking_devices')->cascadeOnDelete();
            $table->foreignId('slot_id')->nullable()->constrained('parking_slots')->nullOnDelete();
            $table->float('distance_cm')->nullable();
            $table->boolean('is_occupied')->default(false);
            $table->unsignedSmallInteger('samples')->default(5);
            $table->unsignedSmallInteger('stable_count')->default(3);
            $table->boolean('is_heartbeat')->default(false);
            $table->integer('rssi')->nullable();
            $table->unsignedBigInteger('seq')->nullable();
            $table->timestamp('measured_at');
            $table->timestamps();
            $table->index(['device_id', 'created_at']);
        });

        Schema::create('device_commands', function (Blueprint $table) {
            $table->id();
            $table->foreignId('device_id')->constrained('parking_devices')->cascadeOnDelete();
            $table->string('command', 48);
            $table->json('payload')->nullable();
            $table->string('status', 24)->default('pending'); // pending | sent | acked
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('device_commands');
        Schema::dropIfExists('sensor_logs');
        Schema::dropIfExists('parking_devices');
    }
};
