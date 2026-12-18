'use client';

import { Activity, Building2, Car, Cpu, Flag, MapPin } from 'lucide-react';
import { PeakHoursChart } from '@/components/PeakHoursChart';
import { FreshnessBadge, StatusBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import type { DashboardOverview, ParkingDevice, ParkingLot, PeakHourPoint } from '@/types/parking';

interface OverviewPanelProps {
  overview: DashboardOverview | null;
  lots: ParkingLot[];
  devices: ParkingDevice[];
  peakHours: PeakHourPoint[];
}

export function OverviewPanel({ overview, lots, devices, peakHours }: OverviewPanelProps) {
  const { lang, t } = useI18n();

  const totalLots = overview?.total_lots ?? lots.length;
  const totalSlots = overview?.total_slots ?? 0;
  const availableSlots = overview?.available_slots ?? 0;
  const occupiedSlots = overview?.occupied_slots ?? 0;
  const onlineDevices = overview?.online_devices ?? devices.filter((d) => d.connection_status === 'online').length;
  const totalDevices = devices.length;
  const openReports = overview?.open_reports ?? 0;
  const occupancyPct = totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-icon kpi-blue">
              <Building2 size={18} />
            </span>
            <span className="card-title" style={{ margin: 0 }}>{t('kpiTotalLots')}</span>
          </div>
          <div className="card-value">{totalLots}</div>
          <div className="kpi-accent-bar" style={{ background: '#2563eb' }} />
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-icon kpi-green">
              <MapPin size={18} />
            </span>
            <span className="card-title" style={{ margin: 0 }}>{t('kpiAvailableSlots')}</span>
          </div>
          <div className="card-value" style={{ color: '#059669' }}>
            {availableSlots}/{totalSlots}
          </div>
          <div className="kpi-accent-bar" style={{ background: '#10b981' }} />
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-icon kpi-amber">
              <Car size={18} />
            </span>
            <span className="card-title" style={{ margin: 0 }}>{t('kpiOccupiedSlots')}</span>
          </div>
          <div className="card-value">{occupiedSlots}</div>
          <div className="kpi-accent-bar" style={{ background: '#f59e0b' }} />
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-icon kpi-emerald">
              <Cpu size={18} />
            </span>
            <span className="card-title" style={{ margin: 0 }}>{t('kpiIotOnline')}</span>
          </div>
          <div className="card-value">
            {onlineDevices}/{totalDevices}
          </div>
          <div className="kpi-accent-bar" style={{ background: '#059669' }} />
        </div>

        <div className="kpi-card">
          <div className="kpi-head">
            <span className="kpi-icon kpi-amber">
              <Flag size={18} />
            </span>
            <span className="card-title" style={{ margin: 0 }}>
              {lang === 'vi' ? 'Phản ánh mở' : 'Open Reports'}
            </span>
          </div>
          <div className="card-value">{openReports}</div>
          <div className="kpi-accent-bar" style={{ background: '#f59e0b' }} />
        </div>
      </div>

      {peakHours.length > 0 && <PeakHoursChart data={peakHours} />}

      <div className="overview-mid-grid">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h3 style={{ margin: 0 }}>{t('nearbyListTitle')}</h3>
            <Activity size={16} color="var(--primary)" />
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t('lotCodeLabel')}</th>
                  <th>{t('lotNameLabel')}</th>
                  <th>{t('kpiAvailableSlots')}</th>
                  <th>{t('status')}</th>
                </tr>
              </thead>
              <tbody>
                {lots.map((lot) => (
                  <tr key={lot.id}>
                    <td><strong>{lot.code}</strong></td>
                    <td>
                      <div><strong>{lot.name}</strong></div>
                      <div style={{ fontSize: 12, color: 'var(--muted)' }}>{lot.address}</div>
                    </td>
                    <td><strong>{lot.available_count ?? 0}/{lot.total_slots ?? 0}</strong></td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <StatusBadge status={lot.status || 'approved'} />
                        <FreshnessBadge level={lot.freshness_level} lastUpdatedAt={lot.last_updated_at} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h3 style={{ margin: 0 }}>{t('occupancyTitle')}</h3>
          <div style={{ fontSize: 34, fontWeight: 800, color: '#0f172a' }}>{occupancyPct}%</div>
          <div style={{ height: 12, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
            <div
              style={{
                width: `${occupancyPct}%`,
                height: '100%',
                background: occupancyPct > 85 ? '#ef4444' : occupancyPct > 60 ? '#f59e0b' : '#10b981',
              }}
            />
          </div>
          <div className="info-banner">{t('feeOnSiteNotice')}</div>
        </div>
      </div>
    </div>
  );
}
