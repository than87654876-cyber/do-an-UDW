<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\ParkingDevice;
use App\Models\ParkingGate;
use App\Models\ParkingLot;
use App\Models\ParkingRate;
use App\Models\ParkingSession;
use App\Models\ParkingSlot;
use App\Models\ParkingZone;
use App\Models\Payment;
use App\Models\Role;
use App\Models\SensorLog;
use App\Models\User;
use App\Models\UserNotification;
use App\Models\Vehicle;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $roles = collect([
            ['name' => 'admin', 'label' => 'Quản trị hệ thống'],
            ['name' => 'owner', 'label' => 'Chủ bãi xe'],
            ['name' => 'staff', 'label' => 'Nhân viên bãi xe'],
            ['name' => 'customer', 'label' => 'Khách hàng'],
        ])->mapWithKeys(fn ($r) => [$r['name'] => Role::firstOrCreate(['name' => $r['name']], $r)]);

        $admin = User::firstOrCreate(
            ['email' => 'admin@parkingo.vn'],
            ['name' => 'Admin PARKINGO', 'phone' => '0901000001', 'password' => Hash::make('Password123!'), 'status' => 'active']
        );
        $admin->roles()->syncWithoutDetaching([$roles['admin']->id, $roles['owner']->id]);

        $owner = User::firstOrCreate(
            ['email' => 'owner@parkingo.vn'],
            ['name' => 'Nguyễn Văn Chủ Bãi', 'phone' => '0901000002', 'password' => Hash::make('Password123!'), 'status' => 'active']
        );
        $owner->roles()->syncWithoutDetaching([$roles['owner']->id]);

        $staff = User::firstOrCreate(
            ['email' => 'staff@parkingo.vn'],
            ['name' => 'Trần Nhân Viên', 'phone' => '0901000003', 'password' => Hash::make('Password123!'), 'status' => 'active']
        );
        $staff->roles()->syncWithoutDetaching([$roles['staff']->id]);

        $customer = User::firstOrCreate(
            ['email' => 'customer@parkingo.vn'],
            ['name' => 'Lê Minh Khách', 'phone' => '0909888777', 'password' => Hash::make('Password123!'), 'status' => 'active']
        );
        $customer->roles()->syncWithoutDetaching([$roles['customer']->id]);

        $customer2 = User::firstOrCreate(
            ['email' => 'linh@parkingo.vn'],
            ['name' => 'Phạm Thu Linh', 'phone' => '0908111222', 'password' => Hash::make('Password123!'), 'status' => 'active']
        );
        $customer2->roles()->syncWithoutDetaching([$roles['customer']->id]);

        // Lot 1: Demo IoT Parking Lot (TP.HCM - Quận 1)
        $lot1 = ParkingLot::firstOrCreate(
            ['code' => 'LOT-01'],
            [
                'owner_id' => $owner->id,
                'name' => 'PARKINGO Smart Hub — Quận 1',
                'address' => '123 Lê Lợi, Phường Bến Thành, Quận 1, TP.HCM',
                'contact_phone' => '0901000002',
                'latitude' => 10.7731,
                'longitude' => 106.7009,
                'open_time' => '05:30',
                'close_time' => '23:30',
                'motorbike_hourly_rate' => 5000,
                'car_hourly_rate' => 25000,
                'is_active' => true,
                'status' => 'approved',
                'last_availability_at' => CarbonImmutable::now(),
            ]
        );

        $zoneMoto = ParkingZone::firstOrCreate(
            ['lot_id' => $lot1->id, 'name' => 'Khu A — Xe máy'],
            ['floor' => 'Tầng trệt', 'vehicle_type' => 'motorbike', 'hourly_rate' => 5000]
        );

        $zoneCar = ParkingZone::firstOrCreate(
            ['lot_id' => $lot1->id, 'name' => 'Khu B — Ô tô (IoT ESP32)'],
            ['floor' => 'Tầng Hầm B1', 'vehicle_type' => 'car', 'hourly_rate' => 25000]
        );

        $now = CarbonImmutable::now();

        $slotsData = [
            ['zone' => $zoneMoto, 'code' => 'A-01', 'type' => 'motorbike', 'status' => 'available', 'sensor' => false, 'uid' => 'ESP32-LOT1-A01', 'tok' => 'pk_dev_esp32_a01_secret_2026'],
            ['zone' => $zoneMoto, 'code' => 'A-02', 'type' => 'motorbike', 'status' => 'occupied',  'sensor' => true,  'uid' => 'ESP32-LOT1-A02', 'tok' => 'pk_dev_esp32_a02_secret_2026'],
            ['zone' => $zoneMoto, 'code' => 'A-03', 'type' => 'motorbike', 'status' => 'available', 'sensor' => false, 'uid' => null, 'tok' => null],
            ['zone' => $zoneCar,  'code' => 'B-01', 'type' => 'car',       'status' => 'available', 'sensor' => false, 'uid' => 'ESP32-LOT1-B01', 'tok' => 'pk_dev_esp32_b01_secret_2026'],
            ['zone' => $zoneCar,  'code' => 'B-02', 'type' => 'car',       'status' => 'reserved',  'sensor' => false, 'uid' => null, 'tok' => null],
            ['zone' => $zoneCar,  'code' => 'B-03', 'type' => 'car',       'status' => 'maintenance', 'sensor' => null, 'uid' => null, 'tok' => null],
        ];

        $createdSlots = [];
        foreach ($slotsData as $item) {
            $slot = ParkingSlot::firstOrCreate(
                ['lot_id' => $lot1->id, 'slot_code' => $item['code']],
                [
                    'zone_id' => $item['zone']->id,
                    'vehicle_type' => $item['type'],
                    'status' => $item['status'],
                    'manual_override' => $item['status'] === 'maintenance',
                    'sensor_occupied' => $item['sensor'],
                    'last_sensor_at' => $item['uid'] ? $now->subSeconds(5) : null,
                ]
            );
            $createdSlots[$item['code']] = $slot;

            if ($item['uid']) {
                $device = ParkingDevice::firstOrCreate(
                    ['device_uid' => $item['uid']],
                    [
                        'api_token_hash' => hash('sha256', $item['tok']),
                        'slot_id' => $slot->id,
                        'connection_status' => 'online',
                        'last_seen_at' => $now->subSeconds(5),
                        'heartbeat_timeout_sec' => 30,
                        'threshold_cm' => $item['type'] === 'car' ? 25.0 : 15.0,
                        'firmware_version' => '1.0.0-esp32',
                        'last_seq' => 100,
                    ]
                );

                SensorLog::firstOrCreate(
                    ['device_id' => $device->id, 'seq' => 100],
                    [
                        'slot_id' => $slot->id,
                        'distance_cm' => $item['sensor'] ? 8.4 : 112.5,
                        'is_occupied' => (bool) $item['sensor'],
                        'samples' => 5,
                        'stable_count' => 3,
                        'is_heartbeat' => true,
                        'rssi' => -56,
                        'measured_at' => $now->subSeconds(5),
                    ]
                );
            }
        }

        // Lot 2: Nearby second parking lot for GPS search comparison
        $lot2 = ParkingLot::firstOrCreate(
            ['code' => 'LOT-02'],
            [
                'owner_id' => $owner->id,
                'name' => 'PARKINGO Nguyễn Huệ Plaza',
                'address' => '68 Nguyễn Huệ, Quận 1, TP.HCM',
                'contact_phone' => '0901000002',
                'latitude' => 10.7745,
                'longitude' => 106.7038,
                'open_time' => '06:00',
                'close_time' => '23:00',
                'motorbike_hourly_rate' => 6000,
                'car_hourly_rate' => 30000,
                'is_active' => true,
                'status' => 'approved',
                'last_availability_at' => CarbonImmutable::now(),
            ]
        );
        $lot2Zone = ParkingZone::firstOrCreate(
            ['lot_id' => $lot2->id, 'name' => 'Khu C — Tổng hợp'],
            ['floor' => 'Tầng 1', 'vehicle_type' => 'car', 'hourly_rate' => 30000]
        );
        foreach (['C-01' => 'car', 'C-02' => 'car', 'C-03' => 'motorbike', 'C-04' => 'motorbike'] as $code => $vType) {
            ParkingSlot::firstOrCreate(
                ['lot_id' => $lot2->id, 'slot_code' => $code],
                ['zone_id' => $lot2Zone->id, 'vehicle_type' => $vType, 'status' => 'available']
            );
        }

        // Lot 3: Sample Pending lot awaiting Admin verification (Spec Section 3.1/3.2)
        $lot3 = ParkingLot::firstOrCreate(
            ['code' => 'LOT-03'],
            [
                'owner_id' => $owner->id,
                'name' => 'Bãi xe Chợ Bến Thành (Chờ duyệt)',
                'address' => '25 Phan Chu Trinh, Phường Bến Thành, Quận 1, TP.HCM',
                'contact_phone' => '0901888999',
                'latitude' => 10.7721,
                'longitude' => 106.6980,
                'open_time' => '06:00',
                'close_time' => '22:00',
                'motorbike_hourly_rate' => 5000,
                'car_hourly_rate' => 22000,
                'is_active' => true,
                'status' => 'pending',
                'last_availability_at' => CarbonImmutable::now(),
            ]
        );
        $lot3Zone = ParkingZone::firstOrCreate(
            ['lot_id' => $lot3->id, 'name' => 'Khu D — Ô tô'],
            ['floor' => 'Tầng trệt', 'vehicle_type' => 'car', 'hourly_rate' => 22000]
        );
        foreach (['D-01' => 'car', 'D-02' => 'car'] as $code => $vType) {
            ParkingSlot::firstOrCreate(
                ['lot_id' => $lot3->id, 'slot_code' => $code],
                ['zone_id' => $lot3Zone->id, 'vehicle_type' => $vType, 'status' => 'available']
            );
        }

        // Fixed Entry/Exit Gate QR codes (hashed in DB per Spec Section 6 Rule 5) & Parking Rates
        ParkingGate::firstOrCreate(
            ['gate_code' => 'GATE-LOT01-IN'],
            [
                'parking_lot_id' => $lot1->id,
                'gate_name' => 'Cổng vào chính — Lê Lợi',
                'gate_type' => 'ENTRY',
                'qr_token_hash' => hash('sha256', 'PKGATE-LOT01-ENTRY-2026'),
                'status' => 'active',
            ]
        );
        ParkingGate::firstOrCreate(
            ['gate_code' => 'GATE-LOT01-OUT'],
            [
                'parking_lot_id' => $lot1->id,
                'gate_name' => 'Cổng ra chính — Lê Lợi',
                'gate_type' => 'EXIT',
                'qr_token_hash' => hash('sha256', 'PKGATE-LOT01-EXIT-2026'),
                'status' => 'active',
            ]
        );
        ParkingGate::firstOrCreate(
            ['gate_code' => 'GATE-LOT02-IN'],
            [
                'parking_lot_id' => $lot2->id,
                'gate_name' => 'Cổng vào — Nguyễn Huệ',
                'gate_type' => 'ENTRY',
                'qr_token_hash' => hash('sha256', 'PKGATE-LOT02-ENTRY-2026'),
                'status' => 'active',
            ]
        );
        ParkingGate::firstOrCreate(
            ['gate_code' => 'GATE-LOT02-OUT'],
            [
                'parking_lot_id' => $lot2->id,
                'gate_name' => 'Cổng ra — Nguyễn Huệ',
                'gate_type' => 'EXIT',
                'qr_token_hash' => hash('sha256', 'PKGATE-LOT02-EXIT-2026'),
                'status' => 'active',
            ]
        );

        ParkingRate::firstOrCreate(
            ['parking_lot_id' => $lot1->id, 'vehicle_type' => 'motorbike', 'pricing_rule' => 'hourly'],
            ['price' => 5000, 'is_active' => true]
        );
        ParkingRate::firstOrCreate(
            ['parking_lot_id' => $lot1->id, 'vehicle_type' => 'car', 'pricing_rule' => 'hourly'],
            ['price' => 25000, 'is_active' => true]
        );

        // Vehicles for customer
        $moto = Vehicle::firstOrCreate(
            ['user_id' => $customer->id, 'plate_number' => '59A3-678.90'],
            ['vehicle_type' => 'motorbike', 'description' => 'Honda SH Mode Trắng']
        );
        $car = Vehicle::firstOrCreate(
            ['user_id' => $customer->id, 'plate_number' => '51H-246.80'],
            ['vehicle_type' => 'car', 'description' => 'VinFast VF 5 Plus']
        );
        $moto2 = Vehicle::firstOrCreate(
            ['user_id' => $customer2->id, 'plate_number' => '59P2-112.34'],
            ['vehicle_type' => 'motorbike', 'description' => 'Yamaha Grande']
        );

        // Sample confirmed booking on B-02 for customer
        if (!Booking::where('booking_code', 'PK-DEMO-001')->exists()) {
            Booking::create([
                'booking_code' => 'PK-DEMO-001',
                'user_id' => $customer->id,
                'lot_id' => $lot1->id,
                'slot_id' => $createdSlots['B-02']->id,
                'vehicle_id' => $car->id,
                'start_time' => $now->subMinutes(5),
                'end_time' => $now->addHours(2),
                'status' => 'confirmed',
                'qr_token' => 'PKQR-' . strtoupper(Str::random(18)),
                'qr_expires_at' => $now->addHours(2),
            ]);
        }

        // Sample active session on A-02 for customer2
        if (!ParkingSession::where('slot_id', $createdSlots['A-02']->id)->where('status', 'active')->exists()) {
            ParkingSession::create([
                'user_id' => $customer2->id,
                'lot_id' => $lot1->id,
                'slot_id' => $createdSlots['A-02']->id,
                'vehicle_id' => $moto2->id,
                'checked_in_by' => $staff->id,
                'check_in_at' => $now->subMinutes(42),
                'fee_amount' => 5000,
                'status' => 'active',
            ]);
        }

        // Sample completed paid session for revenue stats
        if (!ParkingSession::where('status', 'paid')->exists()) {
            $paidSession = ParkingSession::create([
                'user_id' => $customer->id,
                'lot_id' => $lot1->id,
                'slot_id' => $createdSlots['B-01']->id,
                'vehicle_id' => $car->id,
                'checked_in_by' => $staff->id,
                'checked_out_by' => $staff->id,
                'check_in_at' => $now->subHours(3),
                'check_out_at' => $now->subHours(1),
                'duration_minutes' => 120,
                'fee_amount' => 50000,
                'status' => 'paid',
            ]);

            Payment::create([
                'session_id' => $paidSession->id,
                'user_id' => $customer->id,
                'amount' => 50000,
                'method' => 'simulated_vietqr',
                'transaction_ref' => 'VQR-SEED-0001',
                'external_tx_id' => 'BANK-TX-SEED-0001',
                'status' => 'paid',
                'is_simulated' => true,
                'paid_at' => $now->subHours(1),
            ]);
        }

        UserNotification::firstOrCreate(
            ['user_id' => $customer->id, 'title' => 'Chào mừng đến với PARKINGO'],
            [
                'message' => 'Bạn có đặt chỗ PK-DEMO-001 tại vị trí B-02. Hãy đưa mã QR cho nhân viên khi đến bãi.',
                'type' => 'booking',
                'is_read' => false,
            ]
        );
    }
}
