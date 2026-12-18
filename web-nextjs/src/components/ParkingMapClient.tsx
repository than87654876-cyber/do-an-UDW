'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChevronRight, Crosshair, Navigation } from 'lucide-react';
import { useI18n } from '@/context/i18n-context';
import { buildGoogleMapsDirectionsUrl, formatDistance } from '@/lib/api';
import type { ParkingLot } from '@/types/parking';
import { FreshnessBadge } from './StatusBadge';

export interface ParkingMapProps {
  lots: ParkingLot[];
  selectedLot: ParkingLot | null;
  userLocation?: { lat: number; lng: number } | null;
  radiusKm?: number;
  onRequestGps?: () => void;
  onSelectLot: (lot: ParkingLot) => void;
  onViewDetail?: (lot: ParkingLot) => void;
  height?: number;
}

export default function ParkingMapClient({
  lots,
  selectedLot,
  userLocation,
  radiusKm = 5,
  onRequestGps,
  onSelectLot,
  onViewDetail,
  height = 360,
}: ParkingMapProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLat = userLocation?.lat ?? 10.7736;
    const initialLng = userLocation?.lng ?? 106.7018;

    const map = L.map(containerRef.current, {
      center: [initialLat, initialLng],
      zoom: 15,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    userLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const userLayer = userLayerRef.current;
    if (!map || !userLayer) return;

    userLayer.clearLayers();
    if (userLocation) {
      L.circle([userLocation.lat, userLocation.lng], {
        radius: Math.min(radiusKm, 10) * 1000,
        color: '#2563eb',
        weight: 1,
        fillColor: '#3b82f6',
        fillOpacity: 0.06,
      }).addTo(userLayer);

      const userIcon = L.divIcon({
        className: 'parkingo-pin-marker',
        html: '<div class="user-gps-dot"></div>',
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([userLocation.lat, userLocation.lng], { icon: userIcon }).addTo(userLayer);
    }
  }, [userLocation, radiusKm]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    lots.forEach((lot) => {
      const isSelected = selectedLot?.id === lot.id;
      const isOsm = lot.source === 'osm';
      const colorClass = isOsm
        ? 'osm'
        : lot.marker_color || ((lot.available_count ?? 0) > 0 ? 'green' : 'red');
      const label = isOsm ? 'P · OSM' : `P · ${lot.available_count ?? 0}`;

      const icon = L.divIcon({
        className: 'parkingo-pin-marker',
        html: `<div class="pin-bubble ${colorClass} ${isSelected ? 'selected' : ''}">${label}</div>`,
        iconSize: [78, 30],
        iconAnchor: [39, 15],
      });

      const marker = L.marker([lot.latitude, lot.longitude], { icon });
      marker.on('click', () => onSelectLot(lot));
      marker.addTo(layer);
    });

    if (selectedLot) {
      map.setView([selectedLot.latitude, selectedLot.longitude], Math.max(map.getZoom(), 15), {
        animate: true,
      });
    } else if (userLocation) {
      map.setView([userLocation.lat, userLocation.lng], 14, { animate: true });
    }
  }, [lots, selectedLot, userLocation, onSelectLot]);

  const isSelectedOsm = selectedLot?.source === 'osm';
  const motoAvail = selectedLot?.availability_by_type?.motorbike;
  const carAvail = selectedLot?.availability_by_type?.car;

  return (
    <div className="osm-map-wrap" style={{ height }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {onRequestGps && (
        <button type="button" className="locate-fab" onClick={onRequestGps}>
          <Crosshair size={14} /> {t('useMyGps')}
        </button>
      )}

      {selectedLot && (
        <div className="osm-floating-popup">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 13.5, color: '#0f172a' }}>{selectedLot.name}</div>
              <div style={{ fontSize: 11.5, color: '#2563eb', fontWeight: 700, marginTop: 2 }}>
                {selectedLot.distance_km !== undefined ? `• ${formatDistance(selectedLot.distance_km)}` : ''}
              </div>
              {isSelectedOsm ? (
                <div style={{ fontSize: 12, fontWeight: 600, color: '#2563eb', marginTop: 3 }}>{t('osmNote')}</div>
              ) : (
                <>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#059669', marginTop: 3 }}>
                    {t('availableShort')} {selectedLot.available_count ?? 0}/{selectedLot.total_slots ?? 0}{' '}
                    {t('spotsLeft')}
                  </div>
                  {(motoAvail || carAvail) && (
                    <div style={{ fontSize: 11, color: '#475569', marginTop: 2 }}>
                      {t('motorbike')}: {motoAvail?.available_count ?? 0}/{motoAvail?.total_capacity ?? 0} ·{' '}
                      {t('car')}: {carAvail?.available_count ?? 0}/{carAvail?.total_capacity ?? 0}
                    </div>
                  )}
                  <div style={{ marginTop: 5 }}>
                    <FreshnessBadge
                      level={selectedLot.freshness_level}
                      lastUpdatedAt={selectedLot.last_updated_at}
                    />
                  </div>
                </>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <a
                className="btn"
                style={{ padding: '7px 9px' }}
                href={buildGoogleMapsDirectionsUrl(selectedLot.latitude, selectedLot.longitude)}
                target="_blank"
                rel="noreferrer"
                title={t('directions')}
              >
                <Navigation size={15} />
              </a>
              {!isSelectedOsm && onViewDetail && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '7px 10px' }}
                  onClick={() => onViewDetail(selectedLot)}
                  title={t('viewDetail')}
                >
                  <ChevronRight size={16} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
