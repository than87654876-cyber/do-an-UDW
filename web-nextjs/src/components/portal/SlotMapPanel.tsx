'use client';

import { useState } from 'react';
import { Bike, Car } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import { apiRequest } from '@/lib/api';
import type { ParkingLot, ParkingSlot, SlotStatus } from '@/types/parking';

interface SlotMapPanelProps {
  lots: ParkingLot[];
  onRefresh: () => Promise<void>;
  onMessage: (msg: string, isError?: boolean) => void;
}

export function SlotMapPanel({ lots, onRefresh, onMessage }: SlotMapPanelProps) {
  const { t } = useI18n();
  const [selectedLotId, setSelectedLotId] = useState<number>(lots[0]?.id || 1);
  const [selectedZoneId, setSelectedZoneId] = useState<number>(0);

  const activeLot = lots.find((l) => l.id === selectedLotId) || lots[0];
  const zones = activeLot?.zones || [];
  const activeZone = zones.find((z) => z.id === selectedZoneId) || zones[0];
  const slots = activeZone?.slots || [];

  async function handleToggleSlot(slot: ParkingSlot, status: SlotStatus) {
    try {
      await apiRequest(`/slots/${slot.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          manual_override: status === 'maintenance' || status === 'occupied',
        }),
      });
      onMessage(`${slot.slot_code} → ${status}`);
      await onRefresh();
    } catch (e) {
      onMessage((e as Error).message, true);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 260 }}
            value={activeLot?.id || ''}
            onChange={(e) => {
              setSelectedLotId(Number(e.target.value));
              setSelectedZoneId(0);
            }}
          >
            {lots.map((l) => (
              <option key={l.id} value={l.id}>
                {l.code} — {l.name}
              </option>
            ))}
          </select>

          <select
            className="select"
            style={{ width: 220 }}
            value={activeZone?.id || ''}
            onChange={(e) => setSelectedZoneId(Number(e.target.value))}
          >
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} ({z.floor})
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <StatusBadge status="available" />
          <StatusBadge status="occupied" />
          <StatusBadge status="maintenance" />
          <StatusBadge status="unknown" />
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0 }}>{activeZone ? `${activeZone.name} · ${activeZone.floor}` : t('menuSlotMap')}</h3>
          <span className="badge badge-available">{t('laneEntry')} ↓</span>
        </div>

        <div className="compact-slot-grid">
          {slots.map((slot) => (
            <button
              key={slot.id}
              type="button"
              className={`compact-slot-btn slot-tile-${slot.status}`}
              onClick={() =>
                void handleToggleSlot(slot, slot.status === 'available' ? 'occupied' : 'available')
              }
              title={slot.slot_code}
            >
              {slot.vehicle_type === 'motorbike' ? <Bike size={16} /> : <Car size={16} />}
              <span>{slot.slot_code}</span>
              <span style={{ fontSize: 10.5, fontWeight: 600 }}>
                {slot.status === 'available' ? t('st_available') : t('st_occupied')}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
