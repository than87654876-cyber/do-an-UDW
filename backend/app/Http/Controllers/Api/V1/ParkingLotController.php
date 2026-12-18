<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ParkingLot;
use App\Models\ParkingSlot;
use App\Models\ParkingZone;
use App\Services\AuditService;
use App\Services\AvailabilityService;
use App\Services\SlotStateResolver;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class ParkingLotController extends Controller
{
    public function __construct(
        private readonly SlotStateResolver $resolver,
        private readonly AvailabilityService $availability
    ) {}

    private function haversineKm(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $r = 6371.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);
        $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLon / 2) ** 2;
        return round(2 * $r * asin(min(1.0, sqrt($a))), 2);
    }

    private function formatLotWithAvailability(ParkingLot $lot, ?float $lat = null, ?float $lng = null, ?string $vehicleType = null): array
    {
        $lot->loadMissing(['zones.slots.device', 'owner']);
        foreach ($lot->zones as $zone) {
            foreach ($zone->slots as $slot) {
                $this->resolver->resolveAndSave($slot);
            }
        }
        $lot->load(['zones.slots.device', 'owner']);

        $summary = $this->availability->summarizeLot($lot, $vehicleType);
        $distanceKm = ($lat !== null && $lng !== null)
            ? $this->haversineKm($lat, $lng, $lot->latitude, $lot->longitude)
            : null;

        return [
            ...$lot->toArray(),
            ...$summary,
            'source' => 'parkingo',
            'is_partner' => true,
            'distance_km' => $distanceKm,
        ];
    }

    public function nearby(Request $request): JsonResponse
    {
        $lat = $request->query('lat') !== null ? (float) $request->query('lat') : null;
        $lng = $request->query('lng') !== null ? (float) $request->query('lng') : null;
        $radiusKm = (float) $request->query('radius', 25);
        $vehicleType = $request->query('vehicle_type') ?: null;
        $maxPrice = $request->query('max_price') !== null ? (int) $request->query('max_price') : null;
        $onlyAvailable = $request->boolean('only_available');
        $search = trim((string) $request->query('q', ''));

        // Rule: Only approved & active lots appear in public search (Spec Section 11)
        $lots = ParkingLot::with(['zones.slots.device'])
            ->where('is_active', true)
            ->where('status', 'approved')
            ->get()
            ->map(fn (ParkingLot $lot) => $this->formatLotWithAvailability($lot, $lat, $lng, $vehicleType))
            ->filter(function (array $lot) use ($radiusKm, $lat, $lng, $vehicleType, $maxPrice, $onlyAvailable, $search) {
                if ($lat !== null && $lng !== null && $lot['distance_km'] !== null && $lot['distance_km'] > $radiusKm) {
                    return false;
                }
                if ($vehicleType && $lot['total_slots'] === 0) {
                    return false;
                }
                if ($onlyAvailable && $lot['available_count'] <= 0) {
                    return false;
                }
                if ($maxPrice !== null) {
                    $rate = $vehicleType === 'motorbike'
                        ? $lot['motorbike_hourly_rate']
                        : $lot['car_hourly_rate'];
                    if ($rate > $maxPrice) {
                        return false;
                    }
                }
                if ($search !== '') {
                    $haystack = mb_strtolower($lot['name'] . ' ' . $lot['address'] . ' ' . $lot['code']);
                    if (!str_contains($haystack, mb_strtolower($search))) {
                        return false;
                    }
                }
                return true;
            });

        if ($request->boolean('include_osm') && $lat !== null && $lng !== null && $vehicleType === null) {
            $osmLots = $this->fetchOsmParkingLots($lat, $lng, min($radiusKm, 15.0), $lots->all(), $search);
            $lots = $lots->concat($osmLots);
        }

        $sorted = $lots
            ->sortBy(fn (array $lot) => $lot['distance_km'] ?? 9999)
            ->values();

        return response()->json(['data' => $sorted]);
    }

    public function geocode(Request $request): JsonResponse
    {
        $q = trim((string) $request->query('q', ''));
        if ($q === '') {
            return response()->json(['message' => 'Vui lòng nhập địa chỉ hoặc khu vực.'], 422);
        }

        try {
            $res = Http::timeout(5)
                ->withHeaders([
                    'User-Agent' => 'PARKINGO-SmartParking/1.0 (https://parkingo.vn)',
                    'Accept' => 'application/json',
                ])
                ->get('https://nominatim.openstreetmap.org/search', [
                    'q' => $q,
                    'format' => 'json',
                    'limit' => 1,
                ]);

            $items = $res->successful() ? $res->json() : [];
            if (!is_array($items) || count($items) === 0) {
                return response()->json(['message' => 'Không tìm thấy địa điểm này trên bản đồ.'], 404);
            }

            $first = $items[0];
            return response()->json([
                'data' => [
                    'lat' => (float) $first['lat'],
                    'lng' => (float) $first['lon'],
                    'display_name' => (string) ($first['display_name'] ?? $q),
                ],
            ]);
        } catch (\Throwable) {
            return response()->json(['message' => 'Không thể kết nối dịch vụ định vị OpenStreetMap.'], 503);
        }
    }

    private function fetchOsmParkingLots(
        float $lat,
        float $lng,
        float $radiusKm,
        array $existingLots,
        string $search
    ): array {
        $cacheKey = sprintf('osm_parking_%.3f_%.3f_%.1f', $lat, $lng, $radiusKm);

        $raw = Cache::remember($cacheKey, 180, function () use ($lat, $lng, $radiusKm) {
            $deltaLat = $radiusKm / 111.0;
            $deltaLng = $radiusKm / max(20.0, 111.0 * cos(deg2rad($lat)));
            $viewbox = sprintf(
                '%.5f,%.5f,%.5f,%.5f',
                $lng - $deltaLng,
                $lat + $deltaLat,
                $lng + $deltaLng,
                $lat - $deltaLat
            );

            try {
                $response = Http::timeout(5)
                    ->withHeaders([
                        'User-Agent' => 'PARKINGO-SmartParking/1.0 (https://parkingo.vn)',
                        'Accept' => 'application/json',
                    ])
                    ->get('https://nominatim.openstreetmap.org/search', [
                        'q' => 'parking',
                        'format' => 'json',
                        'limit' => 25,
                        'bounded' => 1,
                        'viewbox' => $viewbox,
                    ]);

                return $response->successful() ? $response->json() : [];
            } catch (\Throwable) {
                return [];
            }
        });

        if (!is_array($raw)) {
            return [];
        }

        $results = [];
        foreach ($raw as $item) {
            $pLat = isset($item['lat']) ? (float) $item['lat'] : null;
            $pLng = isset($item['lon']) ? (float) $item['lon'] : null;
            if ($pLat === null || $pLng === null) {
                continue;
            }

            $dist = $this->haversineKm($lat, $lng, $pLat, $pLng);
            if ($dist > $radiusKm) {
                continue;
            }

            $isDuplicate = false;
            foreach ($existingLots as $partner) {
                if ($this->haversineKm($pLat, $pLng, (float) $partner['latitude'], (float) $partner['longitude']) < 0.08) {
                    $isDuplicate = true;
                    break;
                }
            }
            if ($isDuplicate) {
                continue;
            }

            $displayName = (string) ($item['display_name'] ?? '');
            $shortName = trim((string) ($item['name'] ?? ''));
            if ($shortName === '') {
                $parts = array_map('trim', explode(',', $displayName));
                $shortName = 'Bãi đỗ xe ' . ($parts[0] ?? 'Công cộng');
            }

            if ($search !== '' && !str_contains(mb_strtolower($shortName . ' ' . $displayName), mb_strtolower($search))) {
                continue;
            }

            $osmId = (int) ($item['osm_id'] ?? $item['place_id'] ?? random_int(100000, 999999));
            $results[] = [
                'id' => 1000000 + $osmId,
                'code' => 'OSM-' . substr((string) $osmId, -4),
                'name' => $shortName,
                'address' => $displayName,
                'latitude' => $pLat,
                'longitude' => $pLng,
                'open_time' => '24/7',
                'close_time' => '24/7',
                'is_active' => true,
                'status' => 'approved',
                'motorbike_hourly_rate' => 0,
                'car_hourly_rate' => 0,
                'owner_id' => 0,
                'source' => 'osm',
                'is_partner' => false,
                'distance_km' => $dist,
                'available_count' => null,
                'total_slots' => null,
                'freshness_level' => 'unknown',
                'marker_color' => 'blue',
                'osm_url' => "https://www.openstreetmap.org/{$item['osm_type']}/{$osmId}",
            ];
        }

        return $results;
    }

    public function show(ParkingLot $parkingLot): JsonResponse
    {
        return response()->json(['data' => $this->formatLotWithAvailability($parkingLot)]);
    }

    public function availability(ParkingLot $parkingLot): JsonResponse
    {
        $summary = $this->availability->summarizeLot($parkingLot);
        return response()->json([
            'data' => [
                'parking_lot_id' => $parkingLot->id,
                'status' => $parkingLot->status,
                ...$summary,
            ],
        ]);
    }

    public function slots(Request $request, ParkingLot $parkingLot): JsonResponse
    {
        $query = $parkingLot->slots()->with(['zone', 'device']);
        if ($vehicleType = $request->query('vehicle_type')) {
            $query->where('vehicle_type', $vehicleType);
        }
        $slots = $query->orderBy('slot_code')->get();
        foreach ($slots as $slot) {
            $this->resolver->resolveAndSave($slot);
        }
        return response()->json(['data' => $slots->fresh(['zone', 'device'])]);
    }

    /**
     * List all lots visible to Owner/Admin/Staff (including pending, rejected, suspended).
     */
    public function ownerLots(Request $request): JsonResponse
    {
        $user = $request->user();
        $user->loadMissing('roles');

        $query = ParkingLot::with(['zones.slots.device', 'owner'])->orderByDesc('id');
        if (!$user->hasRole('admin', 'staff')) {
            $query->where('owner_id', $user->id);
        }

        $lots = $query->get()->map(fn (ParkingLot $lot) => $this->formatLotWithAvailability($lot));
        return response()->json(['data' => $lots]);
    }

    public function storeLot(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:32', 'unique:parking_lots,code'],
            'name' => ['required', 'string', 'max:150'],
            'address' => ['required', 'string', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:24'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'open_time' => ['nullable', 'string', 'max:10'],
            'close_time' => ['nullable', 'string', 'max:10'],
            'motorbike_hourly_rate' => ['required', 'integer', 'min:0'],
            'car_hourly_rate' => ['required', 'integer', 'min:0'],
            'motorbike_capacity' => ['nullable', 'integer', 'min:0', 'max:50'],
            'car_capacity' => ['nullable', 'integer', 'min:0', 'max:50'],
        ]);

        $user = $request->user();
        $isOwnerRegisterRoute = $request->is('api/v1/owner/*');
        $initialStatus = ($isOwnerRegisterRoute && !$user->hasRole('admin')) ? 'pending' : 'approved';

        $lot = DB::transaction(function () use ($validated, $user, $initialStatus) {
            $lot = ParkingLot::create([
                'owner_id' => $user->id,
                'code' => strtoupper(trim($validated['code'])),
                'name' => $validated['name'],
                'address' => $validated['address'],
                'contact_phone' => $validated['contact_phone'] ?? $user->phone,
                'latitude' => $validated['latitude'],
                'longitude' => $validated['longitude'],
                'open_time' => $validated['open_time'] ?? '06:00',
                'close_time' => $validated['close_time'] ?? '23:00',
                'motorbike_hourly_rate' => $validated['motorbike_hourly_rate'],
                'car_hourly_rate' => $validated['car_hourly_rate'],
                'is_active' => true,
                'status' => $initialStatus,
                'last_availability_at' => CarbonImmutable::now(),
            ]);

            $motoCap = (int) ($validated['motorbike_capacity'] ?? 0);
            if ($motoCap > 0) {
                $zoneM = $lot->zones()->create([
                    'name' => 'Khu A — Xe máy',
                    'floor' => 'Tầng trệt',
                    'vehicle_type' => 'motorbike',
                    'hourly_rate' => $lot->motorbike_hourly_rate,
                ]);
                for ($i = 1; $i <= $motoCap; $i++) {
                    ParkingSlot::create([
                        'lot_id' => $lot->id,
                        'zone_id' => $zoneM->id,
                        'slot_code' => sprintf('M-%02d', $i),
                        'vehicle_type' => 'motorbike',
                        'status' => 'available',
                    ]);
                }
            }

            $carCap = (int) ($validated['car_capacity'] ?? 0);
            if ($carCap > 0) {
                $zoneC = $lot->zones()->create([
                    'name' => 'Khu B — Ô tô',
                    'floor' => 'Tầng Hầm',
                    'vehicle_type' => 'car',
                    'hourly_rate' => $lot->car_hourly_rate,
                ]);
                for ($i = 1; $i <= $carCap; $i++) {
                    ParkingSlot::create([
                        'lot_id' => $lot->id,
                        'zone_id' => $zoneC->id,
                        'slot_code' => sprintf('C-%02d', $i),
                        'vehicle_type' => 'car',
                        'status' => 'available',
                    ]);
                }
            }

            AuditService::log($user->id, 'lot.create', 'parking_lot', $lot->id, [
                'code' => $lot->code,
                'status' => $initialStatus,
            ]);
            AvailabilityService::touchLot($lot->id);

            return $lot;
        });

        return response()->json([
            'message' => $initialStatus === 'pending'
                ? 'Đã gửi đăng ký bãi xe. Đang chờ Admin xác minh & duyệt.'
                : 'Đã tạo bãi xe và kích hoạt thành công.',
            'data' => $this->formatLotWithAvailability($lot),
        ], 201);
    }

    public function updateLot(Request $request, ParkingLot $parkingLot): JsonResponse
    {
        $user = $request->user();
        if ($parkingLot->owner_id !== $user->id && !$user->hasRole('admin')) {
            return response()->json(['message' => 'Bạn không sở hữu bãi xe này.'], 403);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'address' => ['sometimes', 'string', 'max:255'],
            'contact_phone' => ['nullable', 'string', 'max:24'],
            'latitude' => ['sometimes', 'numeric', 'between:-90,90'],
            'longitude' => ['sometimes', 'numeric', 'between:-180,180'],
            'open_time' => ['sometimes', 'string', 'max:10'],
            'close_time' => ['sometimes', 'string', 'max:10'],
            'motorbike_hourly_rate' => ['sometimes', 'integer', 'min:0'],
            'car_hourly_rate' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
            'status' => ['sometimes', 'in:approved,suspended'],
        ]);

        // Owner cannot self-approve a pending or rejected lot
        if (isset($validated['status']) && !$user->hasRole('admin') && in_array($parkingLot->status, ['pending', 'rejected'], true)) {
            unset($validated['status']);
        }

        $parkingLot->update($validated);
        AvailabilityService::touchLot($parkingLot->id);
        AuditService::log($user->id, 'lot.update', 'parking_lot', $parkingLot->id, $validated);

        return response()->json(['data' => $this->formatLotWithAvailability($parkingLot->fresh())]);
    }

    public function approveLot(Request $request, ParkingLot $parkingLot): JsonResponse
    {
        $parkingLot->status = 'approved';
        $parkingLot->is_active = true;
        $parkingLot->last_availability_at = CarbonImmutable::now();
        $parkingLot->save();

        AvailabilityService::touchLot($parkingLot->id);
        AuditService::log($request->user()->id, 'admin.lot_approve', 'parking_lot', $parkingLot->id);
        AuditService::notify(
            $parkingLot->owner_id,
            'Bãi xe đã được duyệt',
            "Bãi xe {$parkingLot->name} ({$parkingLot->code}) đã được Admin duyệt và hiển thị công khai.",
            'lot'
        );

        return response()->json([
            'message' => "Đã duyệt bãi xe {$parkingLot->name}.",
            'data' => $this->formatLotWithAvailability($parkingLot),
        ]);
    }

    public function rejectLot(Request $request, ParkingLot $parkingLot): JsonResponse
    {
        $parkingLot->status = 'rejected';
        $parkingLot->save();

        AvailabilityService::touchLot($parkingLot->id);
        AuditService::log($request->user()->id, 'admin.lot_reject', 'parking_lot', $parkingLot->id);
        AuditService::notify(
            $parkingLot->owner_id,
            'Hồ sơ bãi xe bị từ chối',
            "Bãi xe {$parkingLot->name} chưa đạt yêu cầu xác minh. Vui lòng kiểm tra lại thông tin.",
            'lot'
        );

        return response()->json([
            'message' => "Đã từ chối bãi xe {$parkingLot->name}.",
            'data' => $this->formatLotWithAvailability($parkingLot),
        ]);
    }

    public function suspendLot(Request $request, ParkingLot $parkingLot): JsonResponse
    {
        $parkingLot->status = 'suspended';
        $parkingLot->save();

        AvailabilityService::touchLot($parkingLot->id);
        AuditService::log($request->user()->id, 'admin.lot_suspend', 'parking_lot', $parkingLot->id);

        return response()->json([
            'message' => "Đã tạm ngừng bãi xe {$parkingLot->name}.",
            'data' => $this->formatLotWithAvailability($parkingLot),
        ]);
    }

    public function storeZone(Request $request, ParkingLot $parkingLot): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'floor' => ['nullable', 'string', 'max:32'],
            'vehicle_type' => ['required', 'in:motorbike,car'],
            'hourly_rate' => ['required', 'integer', 'min:0'],
        ]);

        $zone = $parkingLot->zones()->create([
            'name' => $validated['name'],
            'floor' => $validated['floor'] ?? 'Tầng 1',
            'vehicle_type' => $validated['vehicle_type'],
            'hourly_rate' => $validated['hourly_rate'],
        ]);

        AvailabilityService::touchLot($parkingLot->id);
        AuditService::log($request->user()->id, 'zone.create', 'parking_zone', $zone->id);
        return response()->json(['data' => $zone], 201);
    }

    public function storeSlot(Request $request, ParkingLot $parkingLot): JsonResponse
    {
        $validated = $request->validate([
            'zone_id' => ['required', 'exists:parking_zones,id'],
            'slot_code' => ['required', 'string', 'max:24'],
            'vehicle_type' => ['required', 'in:motorbike,car'],
        ]);

        $zone = ParkingZone::where('lot_id', $parkingLot->id)->findOrFail($validated['zone_id']);

        if (ParkingSlot::where('lot_id', $parkingLot->id)->where('slot_code', strtoupper($validated['slot_code']))->exists()) {
            return response()->json(['message' => 'Mã vị trí đã tồn tại trong bãi.'], 422);
        }

        $slot = ParkingSlot::create([
            'lot_id' => $parkingLot->id,
            'zone_id' => $zone->id,
            'slot_code' => strtoupper($validated['slot_code']),
            'vehicle_type' => $validated['vehicle_type'],
            'status' => 'available',
        ]);

        AvailabilityService::touchLot($parkingLot->id);
        AuditService::log($request->user()->id, 'slot.create', 'parking_slot', $slot->id);
        return response()->json(['data' => $slot], 201);
    }

    public function updateSlotStatus(Request $request, ParkingSlot $slot): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:available,reserved,occupied,maintenance,unknown'],
            'manual_override' => ['sometimes', 'boolean'],
        ]);

        $manualOverride = $validated['manual_override'] ?? ($validated['status'] === 'maintenance');
        $slot->status = $validated['status'];
        $slot->manual_override = $manualOverride;
        $slot->save();

        if (!$manualOverride) {
            $this->resolver->resolveAndSave($slot);
        }

        AvailabilityService::touchLot($slot->lot_id);
        AuditService::log($request->user()->id, 'slot.manual_status', 'parking_slot', $slot->id, [
            'status' => $slot->status,
            'manual_override' => $slot->manual_override,
        ]);

        return response()->json(['data' => $slot->fresh(['zone', 'device'])]);
    }
}
