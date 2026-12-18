'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, MapPin, Navigation, ShieldCheck, Zap } from 'lucide-react';
import { FreshnessBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import { buildGoogleMapsDirectionsUrl, formatDistance } from '@/lib/api';
import { DEFAULT_COORDS, FALLBACK_LOTS } from '@/lib/fallback-lots';
import type { ParkingLot } from '@/types/parking';

export default function HomePage() {
  const { t } = useI18n();
  const [lots, setLots] = useState<ParkingLot[]>(FALLBACK_LOTS);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/v1/parking-lots/nearby?lat=${DEFAULT_COORDS.lat}&lng=${DEFAULT_COORDS.lng}&radius=10`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((json) => {
        const list = (json.data || []) as ParkingLot[];
        if (list.length > 0) setLots(list);
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, []);

  return (
    <main style={{ minHeight: 'calc(100vh - 61px)', background: 'var(--bg)' }}>
      <section className="hero-section">
        <div className="hero-inner">
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'rgba(255,255,255,0.14)',
                padding: '6px 12px',
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              <Zap size={14} /> {t('heroBadge')}
            </div>

            <h1 className="hero-title">{t('heroTitle')}</h1>
            <p className="hero-sub">{t('heroSubtitle')}</p>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link
                href="/map"
                className="btn btn-primary"
                style={{ padding: '12px 22px', fontSize: 15 }}
              >
                <MapPin size={17} /> {t('ctaFindMap')}
              </Link>
              <Link
                href="/portal"
                className="btn"
                style={{
                  padding: '12px 20px',
                  fontSize: 15,
                  background: 'rgba(255,255,255,0.14)',
                  borderColor: 'rgba(255,255,255,0.3)',
                  color: '#ffffff',
                }}
              >
                {t('ctaOpenPortal')}
              </Link>
            </div>
          </div>

          <div className="card" style={{ color: 'var(--text)', padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <strong>{t('nearbyListTitle')}</strong>
              <span className="badge badge-available">IoT Realtime</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {lots.slice(0, 3).map((lot) => (
                <div
                  key={lot.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 12,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 13.5 }}>{lot.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{lot.address}</div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
                      <span className="badge badge-available">
                        {t('availableShort')} {lot.available_count ?? 0}/{lot.total_slots ?? 0} {t('spotsLeft')}
                      </span>
                      {lot.distance_km !== undefined && (
                        <span style={{ fontSize: 11.5, color: '#2563eb', fontWeight: 700 }}>
                          {formatDistance(lot.distance_km)}
                        </span>
                      )}
                      <FreshnessBadge level={lot.freshness_level} lastUpdatedAt={lot.last_updated_at} />
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <a
                      className="btn"
                      style={{ padding: '7px 10px' }}
                      href={buildGoogleMapsDirectionsUrl(lot.latitude, lot.longitude)}
                      target="_blank"
                      rel="noreferrer"
                      title={t('directions')}
                    >
                      <Navigation size={14} />
                    </a>
                    <Link href={`/lots/${lot.id}`} className="btn btn-primary" style={{ padding: '7px 10px' }}>
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="hero-stats">
        <div className="trust-card">
          <div className="kpi-icon kpi-green">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14.5 }}>{t('trustFreeTitle')}</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>{t('trustFreeDesc')}</div>
          </div>
        </div>

        <div className="trust-card">
          <div className="kpi-icon kpi-emerald">
            <ShieldCheck size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14.5 }}>{t('trustRealtimeTitle')}</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>{t('trustRealtimeDesc')}</div>
          </div>
        </div>

        <div className="trust-card">
          <div className="kpi-icon kpi-blue">
            <Navigation size={20} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 14.5 }}>{t('trustDirectionsTitle')}</div>
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3 }}>{t('trustDirectionsDesc')}</div>
          </div>
        </div>
      </section>

      <section style={{ maxWidth: 1180, margin: '0 auto 48px', padding: '0 28px' }}>
        <div className="info-banner" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <span>{t('feeOnSiteNotice')}</span>
          <Link href="/map" className="btn btn-primary">
            {t('ctaFindMap')} <ArrowRight size={15} />
          </Link>
        </div>
      </section>
    </main>
  );
}
