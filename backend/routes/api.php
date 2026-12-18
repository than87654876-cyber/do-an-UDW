<?php

use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\BookingController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DeviceController;
use App\Http\Controllers\Api\V1\GateSessionController;
use App\Http\Controllers\Api\V1\ParkingLotController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\SessionController;
use App\Http\Controllers\Api\V1\VehicleController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', fn () => response()->json(['status' => 'ok', 'service' => 'PARKINGO API v1']));

    // Auth
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login']);

    // Public Guest endpoints (browse approved lots & slots + realtime stream)
    Route::get('/parking-lots/nearby', [ParkingLotController::class, 'nearby']);
    Route::get('/parking-lots/geocode', [ParkingLotController::class, 'geocode']);
    Route::get('/parking-lots/{parkingLot}', [ParkingLotController::class, 'show']);
    Route::get('/parking-lots/{parkingLot}/availability', [ParkingLotController::class, 'availability']);
    Route::get('/parking-lots/{parkingLot}/slots', [ParkingLotController::class, 'slots']);
    Route::get('/stream/slots', [DashboardController::class, 'streamSlots']);

    // IoT & Payment Webhook
    Route::post('/devices/ingest', [DeviceController::class, 'ingest']);
    Route::get('/devices/pending-commands', [DeviceController::class, 'pendingCommands']);
    Route::post('/payments/webhook', [PaymentController::class, 'webhook']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout']);
        Route::get('/auth/me', [AuthController::class, 'me']);

        // Customer Vehicles & Bookings
        Route::get('/vehicles', [VehicleController::class, 'index']);
        Route::post('/vehicles', [VehicleController::class, 'store']);
        Route::delete('/vehicles/{vehicle}', [VehicleController::class, 'destroy']);

        Route::get('/bookings', [BookingController::class, 'index']);
        Route::post('/bookings', [BookingController::class, 'store']);
        Route::get('/bookings/{booking}', [BookingController::class, 'show']);
        Route::post('/bookings/{booking}/cancel', [BookingController::class, 'cancel']);
        Route::get('/bookings/{booking}/qr', [BookingController::class, 'qr']);

        // Sessions & Payments & Customer Gate Flow
        Route::get('/sessions', [SessionController::class, 'index']);
        Route::post('/gates/scan', [GateSessionController::class, 'scanGate']);
        Route::post('/parking/check-in', [GateSessionController::class, 'gateCheckIn']);
        Route::get('/parking/sessions/current', [GateSessionController::class, 'currentSession']);
        Route::post('/parking/check-out/preview', [GateSessionController::class, 'checkOutPreview']);
        Route::post('/parking/sessions/{session}/confirm-exit', [GateSessionController::class, 'confirmExit']);
        Route::get('/payments', [PaymentController::class, 'index']);
        Route::post('/payments', [PaymentController::class, 'store']);
        Route::post('/payments/{payment}/simulate-webhook', [PaymentController::class, 'simulateWebhook']);

        // Notifications
        Route::get('/notifications', [DashboardController::class, 'notifications']);
        Route::post('/notifications/{notification}/read', [DashboardController::class, 'markNotificationRead']);

        // Staff / Owner / Admin Operations
        Route::middleware('role:admin,owner,staff')->group(function () {
            Route::post('/sessions/check-in', [SessionController::class, 'checkIn']);
            Route::post('/sessions/{session}/check-out', [SessionController::class, 'checkOut']);
            Route::post('/staff/parking/manual-check', [GateSessionController::class, 'manualCheck']);
            Route::get('/gates', [GateSessionController::class, 'listGatesAndRates']);
            Route::patch('/slots/{slot}/status', [ParkingLotController::class, 'updateSlotStatus']);
            Route::get('/owner/parking-lots', [ParkingLotController::class, 'ownerLots']);
            Route::get('/devices', [DeviceController::class, 'index']);
            Route::get('/devices/{device}/logs', [DeviceController::class, 'logs']);
            Route::post('/devices/heartbeat-check', [DeviceController::class, 'heartbeatCheck']);
            Route::post('/devices/{device}/simulate-offline', [DeviceController::class, 'simulateOffline']);
            Route::post('/devices/{device}/commands', [DeviceController::class, 'sendCommand']);
            Route::get('/dashboard/overview', [DashboardController::class, 'overview']);
        });

        // Owner / Admin Lot Registration & Management
        Route::middleware('role:admin,owner')->group(function () {
            Route::post('/gates', [GateSessionController::class, 'createGate']);
            Route::post('/gates/{gate}/regenerate-qr', [GateSessionController::class, 'regenerateGateQr']);
            Route::post('/rates', [GateSessionController::class, 'createRate']);
            Route::post('/parking-lots', [ParkingLotController::class, 'storeLot']);
            Route::patch('/parking-lots/{parkingLot}', [ParkingLotController::class, 'updateLot']);
            Route::post('/owner/parking-lots', [ParkingLotController::class, 'storeLot']);
            Route::put('/owner/parking-lots/{parkingLot}', [ParkingLotController::class, 'updateLot']);
            Route::post('/owner/parking-lots/{parkingLot}/zones', [ParkingLotController::class, 'storeZone']);
            Route::post('/parking-lots/{parkingLot}/zones', [ParkingLotController::class, 'storeZone']);
            Route::post('/parking-lots/{parkingLot}/slots', [ParkingLotController::class, 'storeSlot']);
        });

        // Admin Governance & Lot Approval
        Route::middleware('role:admin')->group(function () {
            Route::get('/admin/users', [AuthController::class, 'indexUsers']);
            Route::patch('/admin/users/{user}/roles', [AuthController::class, 'updateUserRoles']);
            Route::get('/admin/audit-logs', [DashboardController::class, 'auditLogs']);
            Route::post('/admin/parking-lots/{parkingLot}/approve', [ParkingLotController::class, 'approveLot']);
            Route::post('/admin/parking-lots/{parkingLot}/reject', [ParkingLotController::class, 'rejectLot']);
            Route::post('/admin/parking-lots/{parkingLot}/suspend', [ParkingLotController::class, 'suspendLot']);
        });
    });
});
