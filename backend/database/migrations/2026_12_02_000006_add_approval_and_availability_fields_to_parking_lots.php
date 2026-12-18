<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('parking_lots', function (Blueprint $table) {
            $table->string('status', 24)->default('approved')->after('is_active')->index(); // pending | approved | rejected | suspended
            $table->string('contact_phone', 24)->nullable()->after('address');
            $table->timestamp('last_availability_at')->nullable()->after('status');
        });
    }

    public function down(): void
    {
        Schema::table('parking_lots', function (Blueprint $table) {
            $table->dropColumn(['status', 'contact_phone', 'last_availability_at']);
        });
    }
};
