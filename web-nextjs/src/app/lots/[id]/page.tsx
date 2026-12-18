'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bike, Car, Clock, Flag, MapPin, Navigation, Phone, Star } from 'lucide-react';
import { OpenStateBadge } from '@/components/OpenStateBadge';
import { PeakHoursChart } from '@/components/PeakHoursChart';
import { ReportLotModal } from '@/components/ReportLotModal';
import { FreshnessBadge, StatusBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import { apiRequest, buildGoogleMapsDirectionsUrl, useFavoriteLotIds } from '@/lib/api';
import { FALLBACK_LOTS } from '@/lib/fallback-lots';
import type { ParkingLot, PeakHourPoint } from '@/types/parking';

export default function LotDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { lang, t } = useI18n();
  const { isFavorite, toggleFavorite } = useFavoriteLotIds();
  const [lot, setLot] = useState<ParkingLot | null>(null);
  const [peakHours, setPeakHours] = useState<PeakHourPoint[]>([]);
  const [selectedZoneId, setSelectedZoneId] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchOnce = () => {
      apiRequest<ParkingLot>(`/parking-lots/${id}`)
        .then((data) => {
          if (active) setLot(data);
        })
        .catch(() => {
          if (active) {
            const fallback = FALLBACK_LOTS.find((l) => String(l.id) === id) || FALLBACK_LOTS[0];
            setLot(fallback);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    fetchOnce();
    apiRequest<PeakHourPoint[]>(`/analytics/peak-hours?lot_id=${id}`)
      .then((pts) => {
        if (active) setPeakHours(pts);
      })
      .catch(() => undefined);

    const timer = setInterval(fetchOnce, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [id]);

  if (loading || !lot) {
    return (
      <main style={{ maxWidth: 1080, margin: '24px auto', padding: '0 24px' }}>
        <div className="card">Loading...</div>
      </main>
    );
  }

  const zones = lot.zones || [];
  const activeZone = zones.find((z) => z.id === selectedZoneId) || zones[0];
  const slots = activeZone?.slots || [];
  const moto = lot.availability_by_type?.motorbike;
  const car = lot.availability_by_type?.car;
  const fav = isFavorite(lot.id);

  return (
    <main style={{ maxWidth: 1080, margin: '24px auto 48px', padding: '0 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <Link href="/map" className="btn">
          <ArrowLeft size={15} /> {t('backToMap')}
        </Link>

        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn" onClick={() => toggleFavorite(lot.id)}>
            <Star size={15} color={fav ? '#d97706' : 'currentColor'} fill={fav ? '#f59e0b' : 'none'} />
            {fav ? (lang === 'vi' ? 'Đã lưu' : 'Saved') : lang === 'vi' ? 'Lưu bãi' : 'Save'}
          </button>
          <button type="button" className="btn" onClick={() => setShowReport(true)}>
            <Flag size={15} /> {lang === 'vi' ? 'Báo tình trạng' : 'Report'}
          </button>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 24 }}>{lot.name}</h1>
              <span className="badge badge-approved">{lot.code}</span>
              <OpenStateBadge openTime={lot.open_time} closeTime={lot.close_time} />
              <FreshnessBadge level={lot.freshness_level} lastUpdatedAt={lot.last_updated_at} />
            </div>

            <div style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 8, display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <span>
                <MapPin size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                {lot.address}
              </span>
              <span>
                <Clock size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                {t('openHours')}: {lot.open_time} – {lot.close_time}
              </span>
              {lot.contact_phone && (
                <span>
                  <Phone size={14} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  {t('contactPhone')}: {lot.contact_phone}
                </span>
              )}
            </div>
          </div>

          <a
            href={buildGoogleMapsDirectionsUrl(lot.latitude, lot.longitude)}
            target="_blank"
            rel="noreferrer"
            className="btn btn-primary"
            style={{ padding: '11px 18px', fontSize: 14 }}
          >
            <Navigation size={16} /> {t('directions')}
          </a>
        </div>

        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <div className="kpi-card">
            <div className="card-title">{t('kpiAvailableSlots')}</div>
            <div className="card-value" style={{ color: '#059669' }}>
              {lot.available_count ?? 0}/{lot.total_slots ?? 0}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{t('updatedRealtime')}</div>
          </div>

          <div className="kpi-card">
            <div className="card-title">{t('motorbike')}</div>
            <div className="card-value">
              {moto?.available_count ?? 0}/{moto?.total_capacity ?? 0}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{t('spotsLeft')}</div>
          </div>

          <div className="kpi-card">
            <div className="card-title">{t('car')}</div>
            <div className="card-value">
              {car?.available_count ?? 0}/{car?.total_capacity ?? 0}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{t('spotsLeft')}</div>
          </div>
        </div>

        <div className="info-banner">{t('feeOnSiteNotice')}</div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ margin: 0 }}>{t('slotMapHeading')}</h3>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <StatusBadge status="available" />
            <StatusBadge status="occupied" />
            <StatusBadge status="maintenance" />
            <StatusBadge status="unknown" />
          </div>
        </div>

        {zones.length > 0 ? (
          <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
              {zones.map((z) => (
                <button
                  key={z.id}
                  type="button"
                  className={`btn ${activeZone?.id === z.id ? 'btn-primary' : ''}`}
                  onClick={() => setSelectedZoneId(z.id)}
                >
                  {z.name} ({z.floor})
                </button>
              ))}
            </div>

            <div className="compact-slot-grid">
              {slots.map((slot) => (
                <div key={slot.id} className={`compact-slot-btn slot-tile-${slot.status}`} style={{ cursor: 'default' }}>
                  {slot.vehicle_type === 'motorbike' ? <Bike size={16} /> : <Car size={16} />}
                  <span>{slot.slot_code}</span>
                  <span style={{ fontSize: 10.5, fontWeight: 600 }}>
                    {slot.device ? 'ESP32' : t('simulatedLabel')}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>{t('noLotsFound')}</div>
        )}
      </div>

      {peakHours.length > 0 && <PeakHoursChart data={peakHours} />}

      {showReport && (
        <ReportLotModal
          lotId={lot.id}
          defaultLotName={lot.name}
          latitude={lot.latitude}
          longitude={lot.longitude}
          onClose={() => setShowReport(false)}
        />
      )}
    </main>
  );
}
