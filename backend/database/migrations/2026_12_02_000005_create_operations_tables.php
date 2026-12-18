<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('plate_number', 32);
            $table->string('vehicle_type', 24); // motorbike | car
            $table->string('description')->nullable();
            $table->softDeletes();
            $table->timestamps();
            $table->index(['user_id', 'vehicle_type']);
        });

        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->string('booking_code', 32)->unique();
            $table->foreignId('user_id')->constrained('users');
            $table->foreignId('lot_id')->constrained('parking_lots');
            $table->foreignId('slot_id')->constrained('parking_slots');
            $table->foreignId('vehicle_id')->constrained('vehicles');
            $table->timestamp('start_time');
            $table->timestamp('end_time');
            // pending | confirmed | checked_in | completed | cancelled | expired
            $table->string('status', 24)->default('confirmed')->index();
            $table->string('qr_token', 96)->unique();
            $table->timestamp('qr_expires_at');
            $table->softDeletes();
            $table->timestamps();
            $table->index(['slot_id', 'status', 'start_time', 'end_time']);
        });

        Schema::create('parking_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('booking_id')->nullable()->constrained('bookings')->nullOnDelete();
            $table->foreignId('user_id')->constrained('users');
            $table->foreignId('lot_id')->constrained('parking_lots');
            $table->foreignId('slot_id')->constrained('parking_slots');
            $table->foreignId('vehicle_id')->constrained('vehicles');
            $table->foreignId('checked_in_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('checked_out_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('check_in_at');
            $table->timestamp('check_out_at')->nullable();
            $table->unsignedInteger('duration_minutes')->nullable();
            $table->unsignedInteger('fee_amount')->default(0);
            // active | awaiting_payment | paid | closed
            $table->string('status', 24)->default('active')->index();
            $table->timestamps();
            $table->index(['slot_id', 'status']);
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('session_id')->constrained('parking_sessions');
            $table->foreignId('user_id')->constrained('users');
            $table->unsignedInteger('amount');
            $table->string('method', 32)->default('vietqr'); // vietqr | simulated_vietqr | cash
            $table->string('transaction_ref', 64)->unique();
            $table->string('external_tx_id', 96)->nullable()->unique();
            $table->text('vietqr_payload')->nullable();
            $table->string('vietqr_image_url')->nullable();
            $table->string('status', 24)->default('pending'); // pending | paid | failed
            $table->boolean('is_simulated')->default(false);
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();
        });

        Schema::create('notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title');
            $table->text('message');
            $table->string('type', 32)->default('info');
            $table->boolean('is_read')->default(false);
            $table->timestamps();
        });

        Schema::create('audit_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('action', 64);
            $table->string('entity_type', 64);
            $table->unsignedBigInteger('entity_id')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('notifications');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('parking_sessions');
        Schema::dropIfExists('bookings');
        Schema::dropIfExists('vehicles');
    }
};
