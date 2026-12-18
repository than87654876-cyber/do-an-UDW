import type { FreshnessLevel, LotStatus, MarkerColor, ParkingLot } from '@/types/parking';

interface OsmCacheEntry {
  expiresAt: number;
  lots: ParkingLot[];
}

const osmCache = new Map<string, OsmCacheEntry>();

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371.0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.min(1, Math.sqrt(a))) * 100) / 100;
}

async function queryOverpass(lat: number, lng: number, radiusMeters: number): Promise<ParkingLot[]> {
  const query = `[out:json][timeout:4];(node["amenity"="parking"](around:${radiusMeters},${lat.toFixed(5)},${lng.toFixed(5)});way["amenity"="parking"](around:${radiusMeters},${lat.toFixed(5)},${lng.toFixed(5)}););out center 25;`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': 'PARKINGO-NextJS/2.0',
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as {
      elements?: Array<{
        id: number;
        type: string;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };

    const elements = payload.elements || [];
    return elements
      .map((el) => {
        const elLat = el.lat ?? el.center?.lat;
        const elLng = el.lon ?? el.center?.lon;
        if (elLat === undefined || elLng === undefined) return null;
        const tags = el.tags || {};
        const name = tags.name || tags['name:vi'] || (tags.street ? `Bãi xe ${tags.street}` : 'Bãi giữ xe công cộng');
        const addressParts = [tags['addr:housenumber'], tags['addr:street'], tags['addr:suburb'], tags['addr:city']].filter(Boolean);
        const address = addressParts.length > 0 ? addressParts.join(', ') : `${elLat.toFixed(4)}, ${elLng.toFixed(4)} (OpenStreetMap)`;

        return {
          id: 900000 + (el.id % 90000),
          code: `OSM-${el.id}`,
          name,
          address,
          latitude: elLat,
          longitude: elLng,
          open_time: '00:00',
          close_time: '23:59',
          is_active: true,
          status: 'approved' as LotStatus,
          owner_id: 0,
          source: 'osm' as const,
          is_partner: false,
          available_count: null,
          total_slots: null,
          freshness_level: 'unknown' as FreshnessLevel,
          marker_color: 'blue' as MarkerColor,
          osm_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function queryNominatimFallback(lat: number, lng: number, radiusKm: number): Promise<ParkingLot[]> {
  const delta = Math.min(radiusKm, 10) / 111.0;
  const viewbox = `${(lng - delta).toFixed(5)},${(lat + delta).toFixed(5)},${(lng + delta).toFixed(5)},${(lat - delta).toFixed(5)}`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=20&bounded=1&viewbox=${viewbox}&q=parking`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'PARKINGO-NextJS/2.0',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      osm_id?: number;
      osm_type?: string;
      lat?: string;
      lon?: string;
      name?: string;
      display_name?: string;
    }>;

    return items
      .map((item, idx) => {
        const itemLat = Number(item.lat);
        const itemLng = Number(item.lon);
        if (Number.isNaN(itemLat) || Number.isNaN(itemLng)) return null;
        const osmId = item.osm_id || idx + 1;
        const displayName = item.display_name || 'Bãi giữ xe công cộng';
        const shortName = item.name?.trim() || displayName.split(',')[0]?.trim() || 'Bãi giữ xe OpenStreetMap';
        return {
          id: 900000 + (osmId % 90000),
          code: `OSM-${osmId}`,
          name: shortName,
          address: displayName,
          latitude: itemLat,
          longitude: itemLng,
          open_time: '00:00',
          close_time: '23:59',
          is_active: true,
          status: 'approved' as LotStatus,
          owner_id: 0,
          source: 'osm' as const,
          is_partner: false,
          available_count: null,
          total_slots: null,
          freshness_level: 'unknown' as FreshnessLevel,
          marker_color: 'blue' as MarkerColor,
          osm_url: `https://www.openstreetmap.org/${item.osm_type || 'node'}/${osmId}`,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOsmParkingLots(
  lat: number,
  lng: number,
  radiusKm: number,
  existingLots: ParkingLot[],
  search: string
): Promise<ParkingLot[]> {
  const cappedKm = Math.min(Math.max(radiusKm, 1), 10);
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)},${Math.round(cappedKm)}`;
  const cached = osmCache.get(cacheKey);
  let rawLots: ParkingLot[];

  if (cached && cached.expiresAt > Date.now()) {
    rawLots = cached.lots;
  } else {
    rawLots = await queryOverpass(lat, lng, Math.round(cappedKm * 1000));
    if (rawLots.length === 0) {
      rawLots = await queryNominatimFallback(lat, lng, cappedKm);
    }
    osmCache.set(cacheKey, { expiresAt: Date.now() + 180_000, lots: rawLots });
  }

  return rawLots
    .map((lot) => ({
      ...lot,
      distance_km: haversineKm(lat, lng, lot.latitude, lot.longitude),
    }))
    .filter((lot) => {
      if ((lot.distance_km ?? 999) > radiusKm) return false;
      const nearPartner = existingLots.some(
        (p) => haversineKm(p.latitude, p.longitude, lot.latitude, lot.longitude) < 0.08
      );
      if (nearPartner) return false;
      if (search.trim()) {
        const hay = `${lot.name} ${lot.address}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
}
