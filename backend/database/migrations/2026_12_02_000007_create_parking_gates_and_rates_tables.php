<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('parking_gates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('parking_lot_id')->constrained('parking_lots')->cascadeOnDelete();
            $table->string('gate_code', 48)->unique();
            $table->string('gate_name', 100);
            $table->string('gate_type', 16); // ENTRY | EXIT
            $table->string('qr_token_hash', 128)->unique();
            $table->string('status', 24)->default('active'); // active | inactive
            $table->timestamps();
        });

        Schema::create('parking_rates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('parking_lot_id')->constrained('parking_lots')->cascadeOnDelete();
            $table->string('vehicle_type', 24); // motorbike | car
            $table->string('pricing_rule', 32)->default('hourly'); // hourly | block_2h | flat
            $table->unsignedInteger('price');
            $table->timestamp('effective_from')->nullable();
            $table->timestamp('effective_to')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('parking_sessions', function (Blueprint $table) {
            $table->string('check_in_method', 24)->default('qr_booking')->after('status'); // qr_booking | qr_gate | manual
            $table->string('check_out_method', 24)->nullable()->after('check_in_method'); // qr_gate | manual
            $table->foreignId('entry_gate_id')->nullable()->after('check_out_method')->constrained('parking_gates')->nullOnDelete();
            $table->foreignId('exit_gate_id')->nullable()->after('entry_gate_id')->constrained('parking_gates')->nullOnDelete();
            $table->text('exception_reason')->nullable()->after('exit_gate_id');
        });
    }

    public function down(): void
    {
        Schema::table('parking_sessions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('entry_gate_id');
            $table->dropConstrainedForeignId('exit_gate_id');
            $table->dropColumn(['check_in_method', 'check_out_method', 'exception_reason']);
        });
        Schema::dropIfExists('parking_rates');
        Schema::dropIfExists('parking_gates');
    }
};
