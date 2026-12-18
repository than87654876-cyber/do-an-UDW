'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Crosshair, ExternalLink, Flag, MapPin, Navigation, Search, Star } from 'lucide-react';
import { OpenStateBadge } from '@/components/OpenStateBadge';
import { ParkingMap } from '@/components/ParkingMap';
import { ReportLotModal } from '@/components/ReportLotModal';
import { FreshnessBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import { apiRequest, buildGoogleMapsDirectionsUrl, formatDistance, useFavoriteLotIds } from '@/lib/api';
import { DEFAULT_COORDS, FALLBACK_LOTS } from '@/lib/fallback-lots';
import type { ParkingLot } from '@/types/parking';

export default function MapFinderPage() {
  const router = useRouter();
  const { lang, t } = useI18n();
  const { favoriteIds, isFavorite, toggleFavorite } = useFavoriteLotIds();
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>(DEFAULT_COORDS);
  const [hasRealGps, setHasRealGps] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [addressQuery, setAddressQuery] = useState('');

  const [lots, setLots] = useState<ParkingLot[]>(FALLBACK_LOTS);
  const [selectedLot, setSelectedLot] = useState<ParkingLot | null>(FALLBACK_LOTS[0]);
  const [vehicleFilter, setVehicleFilter] = useState<'' | 'motorbike' | 'car'>('');
  const [search, setSearch] = useState('');
  const [radiusKm, setRadiusKm] = useState('5');
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [includeOsm, setIncludeOsm] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const [reportTarget, setReportTarget] = useState<{
    lotId: number | null;
    name: string;
    lat: number;
    lng: number;
  } | null>(null);

  const requestBrowserGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    setLocating(true);
    setGpsNotice('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setHasRealGps(true);
        setLocationLabel('');
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    let active = true;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!active) return;
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setHasRealGps(true);
        setLocationLabel('');
      },
      () => undefined,
      { enableHighAccuracy: true, timeout: 8000 }
    );
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const q = new URLSearchParams();
    q.set('lat', String(userCoords.lat));
    q.set('lng', String(userCoords.lng));
    q.set('radius', radiusKm);
    if (includeOsm) q.set('include_osm', '1');
    if (onlyAvailable) q.set('only_available', '1');
    if (vehicleFilter) q.set('vehicle_type', vehicleFilter);
    if (search.trim()) q.set('q', search.trim());

    fetch(`/api/v1/parking-lots/nearby?${q.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((json) => {
        const data = (json.data || []) as ParkingLot[];
        setLots(data);
        setSelectedLot((prev) => data.find((l) => l.id === prev?.id) || data[0] || null);
      })
      .catch((err) => {
        if ((err as Error).name === 'AbortError') return;
        setLots(FALLBACK_LOTS);
      });

    return () => controller.abort();
  }, [userCoords, radiusKm, vehicleFilter, search, includeOsm, onlyAvailable]);

  useEffect(() => {
    const es = new EventSource('/api/v1/stream/slots');
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);
    es.addEventListener('availability', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as { lots?: Partial<ParkingLot>[] };
        if (!payload.lots) return;
        const patchMap = new Map(payload.lots.map((l) => [l.id, l]));
        setLots((prev) =>
          prev.map((lot) => {
            const patch = patchMap.get(lot.id);
            return patch ? { ...lot, ...patch } : lot;
          })
        );
        setSelectedLot((prev) => {
          if (!prev) return prev;
          const patch = patchMap.get(prev.id);
          return patch ? { ...prev, ...patch } : prev;
        });
      } catch {
        // Ignore malformed SSE event
      }
    });

    return () => {
      es.close();
      setSseConnected(false);
    };
  }, []);

  async function handleGeocodeAddress(e: React.FormEvent) {
    e.preventDefault();
    if (!addressQuery.trim()) return;
    setLocating(true);
    setGpsNotice('');
    try {
      const geo = await apiRequest<{ lat: number; lng: number; display_name: string }>(
        `/parking-lots/geocode?q=${encodeURIComponent(addressQuery.trim())}`
      );
      setUserCoords({ lat: geo.lat, lng: geo.lng });
      setHasRealGps(true);
      setLocationLabel(geo.display_name);
    } catch (err) {
      setGpsNotice((err as Error).message);
    } finally {
      setLocating(false);
    }
  }

  const visibleLots = onlyFavorites ? lots.filter((l) => isFavorite(l.id)) : lots;

  return (
    <div className="map-explorer">
      <aside className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h3 style={{ margin: 0 }}>{t('filtersTitle')}</h3>

        <div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={requestBrowserGps}
            disabled={locating}
          >
            <Crosshair size={15} /> {locating ? t('locatingGps') : t('useMyGps')}
          </button>

          {hasRealGps && (
            <div style={{ fontSize: 11.5, color: '#059669', marginTop: 6, fontWeight: 600 }}>
              {locationLabel || `${t('gpsActiveNote')} (${userCoords.lat.toFixed(4)}, ${userCoords.lng.toFixed(4)})`}
            </div>
          )}
          {gpsNotice && <div style={{ fontSize: 11.5, color: '#b45309', marginTop: 6 }}>{gpsNotice}</div>}
        </div>

        <form onSubmit={handleGeocodeAddress}>
          <div className="card-title">{t('geocodeHint')}</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="input"
              placeholder={t('geocodePlaceholder')}
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
            />
            <button type="submit" className="btn" disabled={locating}>
              {t('goBtn')}
            </button>
          </div>
        </form>

        <div>
          <div className="card-title">{t('searchLotLabel')}</div>
          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--muted)' }} />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div>
          <div className="card-title">{t('vehicleTypeLabel')}</div>
          <select
            className="select"
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value as '' | 'motorbike' | 'car')}
          >
            <option value="">{t('allTypes')}</option>
            <option value="motorbike">{t('motorbike')}</option>
            <option value="car">{t('car')}</option>
          </select>
        </div>

        <div>
          <div className="card-title">{t('radiusLabel')}</div>
          <select className="select" value={radiusKm} onChange={(e) => setRadiusKm(e.target.value)}>
            <option value="2">{t('within')} 2 km</option>
            <option value="5">{t('within')} 5 km</option>
            <option value="10">{t('within')} 10 km</option>
            <option value="25">{t('within')} 25 km</option>
          </select>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} />
          {t('onlyAvailable')}
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={onlyFavorites} onChange={(e) => setOnlyFavorites(e.target.checked)} />
          {lang === 'vi' ? `Chỉ hiện bãi yêu thích (${favoriteIds.length})` : `Favorites only (${favoriteIds.length})`}
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={includeOsm} onChange={(e) => setIncludeOsm(e.target.checked)} />
          {t('includeOsm')}
        </label>

        <button
          type="button"
          className="btn"
          onClick={() =>
            setReportTarget({
              lotId: null,
              name: '',
              lat: userCoords.lat,
              lng: userCoords.lng,
            })
          }
        >
          <Flag size={14} /> {lang === 'vi' ? 'Đóng góp bãi mới / Báo tin' : 'Suggest / Report Lot'}
        </button>

        <div style={{ fontSize: 11.5, color: sseConnected ? '#059669' : '#64748b', fontWeight: 600 }}>
          • {sseConnected ? t('sseConnected') : t('sseReconnecting')}
        </div>
      </aside>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <ParkingMap
          lots={visibleLots}
          selectedLot={selectedLot}
          userLocation={userCoords}
          radiusKm={Number(radiusKm)}
          onRequestGps={requestBrowserGps}
          onSelectLot={setSelectedLot}
          onViewDetail={(lot) => router.push(`/lots/${lot.id}`)}
          height={390}
        />

        <div className="info-banner">{t('feeOnSiteNotice')}</div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ margin: 0 }}>
              {t('nearbyListTitle')} ({visibleLots.length})
            </h3>
            <span style={{ fontSize: 12, color: '#059669', fontWeight: 700 }}>{t('sortedNearest')}</span>
          </div>

          {visibleLots.length === 0 ? (
            <div style={{ fontSize: 13.5, color: 'var(--muted)', padding: '16px 0' }}>{t('noLotsFound')}</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {visibleLots.map((lot) => {
                const isOsm = lot.source === 'osm';
                const moto = lot.availability_by_type?.motorbike;
                const car = lot.availability_by_type?.car;
                const fav = isFavorite(lot.id);

                return (
                  <div
                    key={lot.id}
                    onClick={() => setSelectedLot(lot)}
                    style={{
                      border: `1.5px solid ${selectedLot?.id === lot.id ? 'var(--primary)' : 'var(--border)'}`,
                      background: selectedLot?.id === lot.id ? 'var(--primary-soft)' : '#ffffff',
                      borderRadius: 12,
                      padding: 14,
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 15 }}>{lot.name}</strong>
                        {isOsm ? (
                          <span className="badge" style={{ background: '#ede9fe', color: '#5b21b6' }}>
                            {t('osmBadge')}
                          </span>
                        ) : (
                          <>
                            <span className="badge badge-available">{t('partnerBadge')}</span>
                            <OpenStateBadge openTime={lot.open_time} closeTime={lot.close_time} />
                            <FreshnessBadge level={lot.freshness_level} lastUpdatedAt={lot.last_updated_at} />
                          </>
                        )}
                      </div>

                      <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
                        <MapPin size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                        {lot.address}
                        {lot.distance_km !== undefined && (
                          <strong style={{ color: '#2563eb' }}> · {formatDistance(lot.distance_km)}</strong>
                        )}
                        {!isOsm && ` · ${lot.open_time}–${lot.close_time}`}
                      </div>

                      {!isOsm && (moto || car) && (
                        <div style={{ fontSize: 12, color: '#334155', marginTop: 4, fontWeight: 600 }}>
                          {t('motorbike')}: {moto?.available_count ?? 0}/{moto?.total_capacity ?? 0} ·{' '}
                          {t('car')}: {car?.available_count ?? 0}/{car?.total_capacity ?? 0}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {!isOsm && (
                        <div style={{ fontWeight: 800, color: '#059669', fontSize: 14, marginRight: 4 }}>
                          {t('availableShort')} {lot.available_count ?? 0}/{lot.total_slots ?? 0} {t('spotsLeft')}
                        </div>
                      )}

                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '7px 9px', color: fav ? '#d97706' : 'var(--muted)' }}
                        title={lang === 'vi' ? 'Lưu yêu thích' : 'Favorite'}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(lot.id);
                        }}
                      >
                        <Star size={14} fill={fav ? '#f59e0b' : 'none'} />
                      </button>

                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '7px 9px' }}
                        title={lang === 'vi' ? 'Báo tình trạng bãi' : 'Report lot'}
                        onClick={(e) => {
                          e.stopPropagation();
                          setReportTarget({
                            lotId: isOsm ? null : lot.id,
                            name: lot.name,
                            lat: lot.latitude,
                            lng: lot.longitude,
                          });
                        }}
                      >
                        <Flag size={14} />
                      </button>

                      <a
                        className="btn"
                        href={buildGoogleMapsDirectionsUrl(lot.latitude, lot.longitude)}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Navigation size={14} /> {t('directions')}
                      </a>

                      {!isOsm && (
                        <Link
                          href={`/lots/${lot.id}`}
                          className="btn btn-primary"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {t('viewDetail')} <ExternalLink size={13} />
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {reportTarget && (
        <ReportLotModal
          lotId={reportTarget.lotId}
          defaultLotName={reportTarget.name}
          latitude={reportTarget.lat}
          longitude={reportTarget.lng}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}
