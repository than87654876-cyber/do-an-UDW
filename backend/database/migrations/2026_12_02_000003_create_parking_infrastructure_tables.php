<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('parking_lots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('owner_id')->constrained('users');
            $table->string('code', 32)->unique();
            $table->string('name');
            $table->string('address');
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->string('open_time', 10)->default('06:00');
            $table->string('close_time', 10)->default('23:00');
            $table->unsignedInteger('motorbike_hourly_rate')->default(5000);
            $table->unsignedInteger('car_hourly_rate')->default(20000);
            $table->boolean('is_active')->default(true);
            $table->softDeletes();
            $table->timestamps();
        });

        Schema::create('parking_zones', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lot_id')->constrained('parking_lots')->cascadeOnDelete();
            $table->string('name');
            $table->string('floor', 32)->default('Tầng 1');
            $table->string('vehicle_type', 24)->default('car'); // motorbike | car
            $table->unsignedInteger('hourly_rate')->default(20000);
            $table->timestamps();
        });

        Schema::create('parking_slots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lot_id')->constrained('parking_lots')->cascadeOnDelete();
            $table->foreignId('zone_id')->constrained('parking_zones')->cascadeOnDelete();
            $table->string('slot_code', 24);
            $table->string('vehicle_type', 24)->default('car');
            // available | reserved | occupied | maintenance | unknown | unregistered
            $table->string('status', 24)->default('available')->index();
            $table->boolean('manual_override')->default(false);
            $table->boolean('sensor_occupied')->nullable();
            $table->timestamp('last_sensor_at')->nullable();
            $table->timestamps();
            $table->unique(['lot_id', 'slot_code']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('parking_slots');
        Schema::dropIfExists('parking_zones');
        Schema::dropIfExists('parking_lots');
    }
};
