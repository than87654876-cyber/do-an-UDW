<?php

namespace Tests\Feature;

use App\Models\ParkingDevice;
use App\Models\ParkingLot;
use App\Models\ParkingSlot;
use App\Models\User;
use App\Models\Vehicle;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class ParkingoApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_rbac_blocks_customer_from_staff_and_admin_endpoints(): void
    {
        $customer = User::where('email', 'customer@parkingo.vn')->firstOrFail();

        $this->actingAs($customer, 'sanctum')
            ->getJson('/api/v1/dashboard/overview')
            ->assertStatus(403);

        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/sessions/check-in', ['qr_token' => 'ANY'])
            ->assertStatus(403);

        $staff = User::where('email', 'staff@parkingo.vn')->firstOrFail();
        $this->actingAs($staff, 'sanctum')
            ->getJson('/api/v1/dashboard/overview')
            ->assertStatus(200);
    }

    public function test_booking_anti_double_booking_and_full_checkin_checkout_payment_flow(): void
    {
        $customer = User::where('email', 'customer@parkingo.vn')->firstOrFail();
        $customer2 = User::where('email', 'linh@parkingo.vn')->firstOrFail();
        $staff = User::where('email', 'staff@parkingo.vn')->firstOrFail();

        $slot = ParkingSlot::where('slot_code', 'A-03')->firstOrFail();
        $moto1 = Vehicle::where('user_id', $customer->id)->where('vehicle_type', 'motorbike')->firstOrFail();
        $moto2 = Vehicle::where('user_id', $customer2->id)->where('vehicle_type', 'motorbike')->firstOrFail();

        $start = CarbonImmutable::now()->addMinutes(5)->toIso8601String();
        $end = CarbonImmutable::now()->addHours(2)->toIso8601String();

        // 1. Customer 1 books A-03
        $res1 = $this->actingAs($customer, 'sanctum')->postJson('/api/v1/bookings', [
            'slot_id' => $slot->id,
            'vehicle_id' => $moto1->id,
            'start_time' => $start,
            'end_time' => $end,
        ]);
        $res1->assertStatus(201);
        $qrToken = $res1->json('data.qr_token');
        $this->assertNotEmpty($qrToken);

        // 2. Customer 2 tries overlapping booking on A-03 -> must fail 409
        $this->actingAs($customer2, 'sanctum')->postJson('/api/v1/bookings', [
            'slot_id' => $slot->id,
            'vehicle_id' => $moto2->id,
            'start_time' => $start,
            'end_time' => $end,
        ])->assertStatus(409);

        // 3. Staff scans QR to check-in
        $checkIn = $this->actingAs($staff, 'sanctum')->postJson('/api/v1/sessions/check-in', [
            'qr_token' => $qrToken,
        ]);
        $checkIn->assertStatus(201);
        $sessionId = $checkIn->json('data.id');

        // Reusing same QR must fail
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/sessions/check-in', [
            'qr_token' => $qrToken,
        ])->assertStatus(409);

        // 4. Staff checks out session -> calculates fee >= 5000
        $checkOut = $this->actingAs($staff, 'sanctum')->postJson("/api/v1/sessions/{$sessionId}/check-out");
        $checkOut->assertStatus(200);
        $this->assertGreaterThanOrEqual(5000, $checkOut->json('data.fee_amount'));

        // 5. Customer creates VietQR payment & webhook confirms idempotently
        $paymentRes = $this->actingAs($customer, 'sanctum')->postJson('/api/v1/payments', [
            'session_id' => $sessionId,
            'method' => 'vietqr',
        ]);
        $paymentRes->assertStatus(201);
        $txRef = $paymentRes->json('data.transaction_ref');
        $amount = $paymentRes->json('data.amount');

        $this->postJson('/api/v1/payments/webhook', [
            'transaction_ref' => $txRef,
            'external_tx_id' => 'BANK-UNIT-001',
            'amount' => $amount,
        ])->assertStatus(200)->assertJsonPath('data.status', 'paid');

        // Duplicate webhook is idempotent
        $this->postJson('/api/v1/payments/webhook', [
            'transaction_ref' => $txRef,
            'external_tx_id' => 'BANK-UNIT-001',
            'amount' => $amount,
        ])->assertStatus(200)->assertJsonPath('data.status', 'paid');
    }

    public function test_iot_ingest_and_reserved_protection_and_offline_unknown(): void
    {
        $admin = User::where('email', 'admin@parkingo.vn')->firstOrFail();

        // Reject bad device token
        $this->postJson('/api/v1/devices/ingest', [
            'device_uid' => 'ESP32-LOT1-A01',
            'slot_code' => 'A-01',
            'is_occupied' => true,
        ], ['X-Device-Token' => 'wrong-token'])->assertStatus(401);

        // Valid device reading marks slot unregistered (car without booking)
        $this->postJson('/api/v1/devices/ingest', [
            'device_uid' => 'ESP32-LOT1-A01',
            'slot_code' => 'A-01',
            'distance_cm' => 7.2,
            'is_occupied' => true,
            'seq' => 501,
        ], ['X-Device-Token' => 'pk_dev_esp32_a01_secret_2026'])
            ->assertStatus(200)
            ->assertJsonPath('data.slot_status', 'unregistered');

        // Simulate offline -> slot transitions to unknown instead of available
        $device = ParkingDevice::where('device_uid', 'ESP32-LOT1-A01')->firstOrFail();
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/devices/{$device->id}/simulate-offline")
            ->assertStatus(200);

        $this->assertEquals('unknown', ParkingSlot::where('slot_code', 'A-01')->value('status'));
    }

    public function test_nearby_merges_osm_lots_and_sorts_from_nearest(): void
    {
        Http::fake([
            'nominatim.openstreetmap.org/*' => Http::response([
                [
                    'osm_type' => 'way',
                    'osm_id' => 987654,
                    'lat' => '10.7732',
                    'lon' => '106.7010',
                    'display_name' => 'Pasteur, Quận 1, TP.HCM',
                    'name' => 'Bãi đỗ xe Pasteur',
                ],
                [
                    'osm_type' => 'way',
                    'osm_id' => 987655,
                    'lat' => '10.7700',
                    'lon' => '106.6950',
                    'display_name' => 'Phạm Ngũ Lão, Quận 1, TP.HCM',
                    'name' => '',
                ],
            ], 200),
        ]);

        $res = $this->getJson('/api/v1/parking-lots/nearby?lat=10.7731&lng=106.7009&radius=10&include_osm=1');
        $res->assertStatus(200);
        $items = $res->json('data');

        $this->assertGreaterThanOrEqual(3, count($items));
        // Must be strictly sorted ascending by distance_km
        for ($i = 1; $i < count($items); $i++) {
            $this->assertGreaterThanOrEqual($items[$i - 1]['distance_km'], $items[$i]['distance_km']);
        }
        $this->assertContains('osm', array_column($items, 'source'));
        $this->assertContains('parkingo', array_column($items, 'source'));
    }

    public function test_owner_lot_registration_admin_approval_and_availability_snapshot(): void
    {
        $owner = User::where('email', 'owner@parkingo.vn')->firstOrFail();
        $admin = User::where('email', 'admin@parkingo.vn')->firstOrFail();

        // Owner registers new lot -> must start as pending & NOT appear in public nearby search
        $createRes = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/owner/parking-lots', [
            'code' => 'LOT-NEW-99',
            'name' => 'Bãi xe Thảo Điền Test',
            'address' => '10 Xuân Thủy, Thủ Đức, TP.HCM',
            'latitude' => 10.8035,
            'longitude' => 106.7335,
            'motorbike_hourly_rate' => 4000,
            'car_hourly_rate' => 20000,
            'motorbike_capacity' => 4,
            'car_capacity' => 2,
        ]);
        $createRes->assertStatus(201)->assertJsonPath('data.status', 'pending');
        $newLotId = $createRes->json('data.id');

        $nearbyBefore = $this->getJson('/api/v1/parking-lots/nearby?lat=10.8035&lng=106.7335&radius=10');
        $this->assertNotContains($newLotId, array_column($nearbyBefore->json('data'), 'id'));

        // Admin approves lot -> now visible in public search with per-vehicle availability
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/admin/parking-lots/{$newLotId}/approve")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'approved');

        $nearbyAfter = $this->getJson('/api/v1/parking-lots/nearby?lat=10.8035&lng=106.7335&radius=10');
        $this->assertContains($newLotId, array_column($nearbyAfter->json('data'), 'id'));

        // Owner updates hourly rate
        $this->actingAs($owner, 'sanctum')
            ->putJson("/api/v1/owner/parking-lots/{$newLotId}", ['car_hourly_rate' => 22000])
            ->assertStatus(200)
            ->assertJsonPath('data.car_hourly_rate', 22000);

        // Availability snapshot endpoint returns motorbike & car capacities
        $this->getJson("/api/v1/parking-lots/{$newLotId}/availability")
            ->assertStatus(200)
            ->assertJsonPath('data.availability_by_type.motorbike.total_capacity', 4)
            ->assertJsonPath('data.availability_by_type.car.total_capacity', 2);
    }

    public function test_gate_qr_entry_exit_payment_confirm_exit_and_staff_manual_check(): void
    {
        $customer = User::where('email', 'customer@parkingo.vn')->firstOrFail();
        $staff = User::where('email', 'staff@parkingo.vn')->firstOrFail();
        $moto = Vehicle::where('user_id', $customer->id)->where('vehicle_type', 'motorbike')->firstOrFail();

        // 1. Scanning EXIT gate on check-in must fail (422)
        $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/parking/check-in', [
                'qr_token' => 'PKGATE-LOT01-EXIT-2026',
                'vehicle_id' => $moto->id,
            ])
            ->assertStatus(422);

        // 2. Scan ENTRY gate QR -> creates Active session
        $checkIn = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/parking/check-in', [
                'qr_token' => 'PKGATE-LOT01-ENTRY-2026',
                'vehicle_id' => $moto->id,
            ]);
        $checkIn->assertStatus(201)->assertJsonPath('data.status', 'active');
        $sessionId = $checkIn->json('data.id');
        $slotId = $checkIn->json('data.slot_id');

        // 3. Scan EXIT gate QR -> check-out/preview
        $preview = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/parking/check-out/preview', [
                'qr_token' => 'PKGATE-LOT01-EXIT-2026',
                'session_id' => $sessionId,
            ]);
        $preview->assertStatus(200)
            ->assertJsonPath('data.session.status', 'awaiting_payment');

        // Confirm exit BEFORE payment must be blocked (409)
        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/parking/sessions/{$sessionId}/confirm-exit")
            ->assertStatus(409);

        // 4. Create VietQR payment & simulate webhook -> slot remains occupied until confirm-exit
        $pay = $this->actingAs($customer, 'sanctum')
            ->postJson('/api/v1/payments', ['session_id' => $sessionId, 'method' => 'vietqr'])
            ->assertStatus(201);
        $txRef = $pay->json('data.transaction_ref');
        $amount = $pay->json('data.amount');

        $this->postJson('/api/v1/payments/webhook', [
            'transaction_ref' => $txRef,
            'external_tx_id' => 'BANK-GATE-999',
            'amount' => $amount,
        ])->assertStatus(200);

        $this->assertEquals('occupied', ParkingSlot::findOrFail($slotId)->status);

        // 5. Customer confirms exit -> session closed and slot released to available
        $this->actingAs($customer, 'sanctum')
            ->postJson("/api/v1/parking/sessions/{$sessionId}/confirm-exit")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'closed');

        $this->assertEquals('available', ParkingSlot::findOrFail($slotId)->status);

        // 6. Staff manual walk-in entry + manual exit with reason
        $walkIn = $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/staff/parking/manual-check', [
                'action' => 'walk_in_entry',
                'reason' => 'Khách mất mạng điện thoại',
                'lot_id' => 1,
                'plate_number' => '59X1-999.88',
                'vehicle_type' => 'motorbike',
            ]);
        $walkIn->assertStatus(200)->assertJsonPath('data.check_in_method', 'manual');
        $walkInId = $walkIn->json('data.id');

        $this->actingAs($staff, 'sanctum')
            ->postJson('/api/v1/staff/parking/manual-check', [
                'action' => 'manual_exit',
                'reason' => 'Thanh toán tiền mặt tại cổng do mất kết nối app',
                'session_id' => $walkInId,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'closed');
    }
}
