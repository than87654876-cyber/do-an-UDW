import {
  fetchOsmParkingLots,
  jsonOk,
  jsonOptions,
  listApprovedLots,
} from '@/lib/server-store';
import type { VehicleType } from '@/types/parking';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const latParam = searchParams.get('lat');
  const lngParam = searchParams.get('lng');
  const lat = latParam !== null ? Number(latParam) : null;
  const lng = lngParam !== null ? Number(lngParam) : null;
  const radiusKm = Number(searchParams.get('radius') || '25');
  const vehicleParam = searchParams.get('vehicle_type');
  const vehicleType: VehicleType | null =
    vehicleParam === 'motorbike' || vehicleParam === 'car' ? vehicleParam : null;
  const onlyAvailable = searchParams.get('only_available') === '1' || searchParams.get('only_available') === 'true';
  const includeOsm = searchParams.get('include_osm') === '1' || searchParams.get('include_osm') === 'true';
  const search = (searchParams.get('q') || '').trim();

  let results = listApprovedLots(lat, lng, vehicleType).filter((lot) => {
    if (lat !== null && lng !== null && lot.distance_km !== undefined && lot.distance_km > radiusKm) {
      return false;
    }
    if (vehicleType && (lot.total_slots ?? 0) === 0) {
      return false;
    }
    if (onlyAvailable && (lot.available_count ?? 0) <= 0) {
      return false;
    }
    if (search) {
      const hay = `${lot.name} ${lot.address} ${lot.code}`.toLowerCase();
      if (!hay.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  if (includeOsm && lat !== null && lng !== null && !vehicleType) {
    const osmLots = await fetchOsmParkingLots(lat, lng, Math.min(radiusKm, 15), results, search);
    results = [...results, ...osmLots];
  }

  results.sort((a, b) => (a.distance_km ?? 9999) - (b.distance_km ?? 9999));
  return jsonOk(results, 200, undefined, req);
}
