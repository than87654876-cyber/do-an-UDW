'use client';

import { useState } from 'react';
import { StatusBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import { apiRequest } from '@/lib/api';
import type { ParkingDevice, SensorLog } from '@/types/parking';

interface IotPanelProps {
  devices: ParkingDevice[];
  logs: SensorLog[];
  onRefresh: () => Promise<void>;
  onMessage: (msg: string, isError?: boolean) => void;
}

const DEMO_DEVICE_TOKENS: Record<string, string> = {
  'ESP32-LOT1-A01': 'pk_dev_esp32_a01_secret_2026',
  'ESP32-LOT1-A02': 'pk_dev_esp32_a02_secret_2026',
  'ESP32-LOT1-B01': 'pk_dev_esp32_b01_secret_2026',
};

export function IotPanel({ devices, logs, onRefresh, onMessage }: IotPanelProps) {
  const { lang, t } = useI18n();
  const [selectedLogs, setSelectedLogs] = useState<SensorLog[]>(logs);
  const [simUid, setSimUid] = useState(devices[0]?.device_uid || 'ESP32-LOT1-A01');
  const [simOccupied, setSimOccupied] = useState(true);
  const [simDist, setSimDist] = useState('9.5');

  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  async function handleHeartbeatSweep() {
    try {
      const res = await apiRequest<{ checked: number; offline_count: number }>('/devices/heartbeat-check', {
        method: 'POST',
      });
      onMessage(`${res.checked} checked · ${res.offline_count} offline`);
      await onRefresh();
    } catch (e) {
      onMessage((e as Error).message, true);
    }
  }

  async function handleSimulateOffline(device: ParkingDevice) {
    try {
      await apiRequest(`/devices/${device.id}/simulate-offline`, { method: 'POST' });
      onMessage(`${device.device_uid} → Offline`);
      await onRefresh();
    } catch (e) {
      onMessage((e as Error).message, true);
    }
  }

  async function handleLoadLogs(device: ParkingDevice) {
    try {
      const data = await apiRequest<SensorLog[]>(`/devices/${device.id}/logs`);
      setSelectedLogs(data);
    } catch (e) {
      onMessage((e as Error).message, true);
    }
  }

  async function handleSimulateTelemetry(e: React.FormEvent) {
    e.preventDefault();
    const token = DEMO_DEVICE_TOKENS[simUid] || '';
    try {
      const res = await apiRequest<{ slot_status: string }>('/devices/ingest', {
        method: 'POST',
        headers: { 'X-Device-Token': token },
        body: JSON.stringify({
          device_uid: simUid,
          distance_cm: Number(simDist),
          is_occupied: simOccupied,
          samples: 5,
          stable_count: 3,
          heartbeat: false,
          rssi: -54,
          seq: Math.floor(Date.now() / 1000),
          measured_at: new Date().toISOString(),
        }),
      });
      onMessage(`${simUid} → ${res.slot_status}`);
      await onRefresh();
    } catch (err) {
      onMessage((err as Error).message, true);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
          <h3 style={{ margin: 0 }}>{t('menuIot')}</h3>
          <button type="button" className="btn" onClick={() => void handleHeartbeatSweep()}>
            {t('iotSweepBtn')}
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Device UID</th>
                <th>Slot</th>
                <th>{t('status')}</th>
                <th>Last Seen</th>
                <th>{t('action')}</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id}>
                  <td><strong>{d.device_uid}</strong></td>
                  <td>{d.slot?.slot_code || d.slot_code || d.slot_id || '-'}</td>
                  <td><StatusBadge status={d.connection_status} /></td>
                  <td>{d.last_seen_at ? new Date(d.last_seen_at).toLocaleTimeString(locale) : '-'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => void handleLoadLogs(d)}>
                        Logs
                      </button>
                      <button type="button" className="btn btn-warning" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => void handleSimulateOffline(d)}>
                        Offline
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <form className="card" onSubmit={handleSimulateTelemetry} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'end' }}>
        <div style={{ gridColumn: '1 / -1' }}>
          <h3 style={{ margin: 0 }}>{t('iotSimTitle')}</h3>
        </div>
        <div>
          <div className="card-title">Device UID</div>
          <select className="select" value={simUid} onChange={(e) => setSimUid(e.target.value)}>
            {devices.map((d) => (
              <option key={d.id} value={d.device_uid}>{d.device_uid}</option>
            ))}
          </select>
        </div>
        <div>
          <div className="card-title">State</div>
          <select className="select" value={simOccupied ? '1' : '0'} onChange={(e) => setSimOccupied(e.target.value === '1')}>
            <option value="1">{t('st_occupied')}</option>
            <option value="0">{t('st_available')}</option>
          </select>
        </div>
        <div>
          <div className="card-title">Distance (cm)</div>
          <input className="input" value={simDist} onChange={(e) => setSimDist(e.target.value)} />
        </div>
        <button type="submit" className="btn btn-primary">{t('iotSimSend')}</button>
      </form>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{t('iotLogsTitle')}</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Device</th>
                <th>Distance</th>
                <th>{t('status')}</th>
                <th>Measured At</th>
              </tr>
            </thead>
            <tbody>
              {(selectedLogs.length > 0 ? selectedLogs : logs).slice(0, 10).map((log) => (
                <tr key={log.id}>
                  <td>{log.device_uid || log.device_id}</td>
                  <td>{log.distance_cm ?? '-'} cm</td>
                  <td><StatusBadge status={log.is_occupied ? 'occupied' : 'available'} /></td>
                  <td>{new Date(log.measured_at).toLocaleTimeString(locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
