'use client';

import { useI18n } from '@/context/i18n-context';
import type { PeakHourPoint } from '@/types/parking';

export function PeakHoursChart({ data, title }: { data: PeakHourPoint[]; title?: string }) {
  const { lang } = useI18n();
  const heading =
    title || (lang === 'vi' ? 'Mật độ gửi xe theo khung giờ (IoT)' : 'Hourly Occupancy Pattern (IoT)');
  const sub =
    lang === 'vi'
      ? 'Giúp tài xế nhận biết giờ cao điểm hay hết chỗ — không liên quan đến phí gửi xe'
      : 'Helps drivers spot busy hours — purely capacity telemetry';

  const peak = data.reduce<PeakHourPoint | null>(
    (best, cur) => (!best || cur.occupancy_pct > best.occupancy_pct ? cur : best),
    null
  );

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 15 }}>{heading}</h3>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>{sub}</div>
        </div>
        {peak && peak.occupancy_pct > 0 && (
          <span className="badge badge-pending">
            {lang === 'vi' ? 'Cao điểm' : 'Peak'}: {peak.label} ({peak.occupancy_pct}%)
          </span>
        )}
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 132, paddingTop: 12 }}>
        {data.map((pt) => {
          const pct = Math.max(4, pt.occupancy_pct);
          const color =
            pt.occupancy_pct >= 80 ? '#ef4444' : pt.occupancy_pct >= 55 ? '#f59e0b' : '#10b981';
          return (
            <div
              key={pt.hour}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                height: '100%',
                justifyContent: 'flex-end',
              }}
              title={`${pt.label}: ${pt.occupancy_pct}% (${pt.samples} samples)`}
            >
              <span style={{ fontSize: 10, color: 'var(--muted)', fontWeight: 700 }}>
                {pt.occupancy_pct > 0 ? `${pt.occupancy_pct}%` : ''}
              </span>
              <div
                style={{
                  width: '100%',
                  maxWidth: 26,
                  height: `${Math.round((pct / 100) * 84)}px`,
                  background: pt.samples > 0 ? color : '#e2e8f0',
                  borderRadius: '6px 6px 2px 2px',
                }}
              />
              <span style={{ fontSize: 10, color: 'var(--muted)' }}>{pt.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
