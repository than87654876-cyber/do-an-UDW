'use client';

import { useState } from 'react';
import { MapPicker } from '@/components/MapPicker';
import { FreshnessBadge, StatusBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import { apiRequest } from '@/lib/api';
import type { ParkingLot, ParkingSlot, SlotStatus } from '@/types/parking';

interface LotsPanelProps {
  lots: ParkingLot[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onMessage: (msg: string, isError?: boolean) => void;
}

export function LotsPanel({ lots, canManage, onRefresh, onMessage }: LotsPanelProps) {
  const { lang, t } = useI18n();
  const [selectedLotId, setSelectedLotId] = useState<number>(lots[0]?.id || 1);
  const [showCreateLot, setShowCreateLot] = useState(false);

  const [lotCode, setLotCode] = useState('');
  const [lotName, setLotName] = useState('');
  const [lotAddress, setLotAddress] = useState('');
  const [contactPhone, setContactPhone] = useState('0901234567');
  const [latitude, setLatitude] = useState('10.7769');
  const [longitude, setLongitude] = useState('106.7009');
  const [motoCap, setMotoCap] = useState('6');
  const [carCap, setCarCap] = useState('4');

  const [editingLot, setEditingLot] = useState(false);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editOpenTime, setEditOpenTime] = useState('06:00');
  const [editCloseTime, setEditCloseTime] = useState('23:00');

  const [zoneName, setZoneName] = useState('');
  const [zoneFloor, setZoneFloor] = useState('');
  const [zoneType, setZoneType] = useState<'motorbike' | 'car'>('car');

  const [newSlotCode, setNewSlotCode] = useState('');
  const [newSlotZoneId, setNewSlotZoneId] = useState<number>(0);
  const [newSlotType, setNewSlotType] = useState<'motorbike' | 'car'>('car');

  const activeLot = lots.find((l) => l.id === selectedLotId) || lots[0];

  async function handleGeocodeAddress() {
    if (!lotAddress.trim()) return;
    try {
      const res = await apiRequest<{ lat: number; lng: number }>(
        `/parking-lots/geocode?q=${encodeURIComponent(lotAddress.trim())}`
      );
      setLatitude(String(res.lat));
      setLongitude(String(res.lng));
      onMessage(`GPS: ${res.lat.toFixed(5)}, ${res.lng.toFixed(5)}`);
    } catch (err) {
      onMessage((err as Error).message, true);
    }
  }

  async function handleCreateLot(e: React.FormEvent) {
    e.preventDefault();
    try {
      const created = await apiRequest<ParkingLot>('/owner/parking-lots', {
        method: 'POST',
        body: JSON.stringify({
          code: lotCode.trim().toUpperCase(),
          name: lotName.trim(),
          address: lotAddress.trim(),
          contact_phone: contactPhone.trim(),
          latitude: Number(latitude),
          longitude: Number(longitude),
          motorbike_capacity: Number(motoCap),
          car_capacity: Number(carCap),
        }),
      });
      setShowCreateLot(false);
      setLotCode('');
      setLotName('');
      setLotAddress('');
      setSelectedLotId(created.id);
      onMessage(`${created.name} (${created.status})`);
      await onRefresh();
    } catch (err) {
      onMessage((err as Error).message, true);
    }
  }

  function startEditLot(lot: ParkingLot) {
    setEditName(lot.name);
    setEditAddress(lot.address);
    setEditOpenTime(lot.open_time);
    setEditCloseTime(lot.close_time);
    setEditingLot(true);
  }

  async function handleSaveLotEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLot) return;
    try {
      await apiRequest(`/owner/parking-lots/${activeLot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          address: editAddress.trim(),
          open_time: editOpenTime,
          close_time: editCloseTime,
        }),
      });
      setEditingLot(false);
      onMessage(activeLot.code);
      await onRefresh();
    } catch (err) {
      onMessage((err as Error).message, true);
    }
  }

  async function handleAddZone(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLot || !zoneName.trim()) return;
    try {
      await apiRequest(`/parking-lots/${activeLot.id}/zones`, {
        method: 'POST',
        body: JSON.stringify({
          name: zoneName.trim(),
          floor: zoneFloor.trim() || 'Tầng trệt',
          vehicle_type: zoneType,
        }),
      });
      setZoneName('');
      setZoneFloor('');
      onMessage(t('addZoneTitle'));
      await onRefresh();
    } catch (err) {
      onMessage((err as Error).message, true);
    }
  }

  async function handleAddSlot(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLot || !newSlotCode.trim()) return;
    const zoneId = newSlotZoneId || activeLot.zones?.[0]?.id;
    if (!zoneId) return;
    try {
      await apiRequest(`/parking-lots/${activeLot.id}/slots`, {
        method: 'POST',
        body: JSON.stringify({
          zone_id: zoneId,
          slot_code: newSlotCode.trim().toUpperCase(),
          vehicle_type: newSlotType,
        }),
      });
      setNewSlotCode('');
      onMessage(newSlotCode.trim().toUpperCase());
      await onRefresh();
    } catch (err) {
      onMessage((err as Error).message, true);
    }
  }

  async function handleSetSlotStatus(slot: ParkingSlot, status: SlotStatus) {
    try {
      await apiRequest(`/slots/${slot.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, manual_override: status === 'maintenance' || status === 'occupied' }),
      });
      onMessage(`${slot.slot_code} → ${status}`);
      await onRefresh();
    } catch (err) {
      onMessage((err as Error).message, true);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 320 }}
              value={activeLot?.id || ''}
              onChange={(e) => setSelectedLotId(Number(e.target.value))}
            >
              {lots.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} — {l.name}
                </option>
              ))}
            </select>
            {activeLot && (
              <>
                <StatusBadge status={activeLot.status || 'approved'} />
                <FreshnessBadge level={activeLot.freshness_level} lastUpdatedAt={activeLot.last_updated_at} />
              </>
            )}
          </div>

          {canManage && (
            <div style={{ display: 'flex', gap: 8 }}>
              {activeLot && (
                <button type="button" className="btn" onClick={() => startEditLot(activeLot)}>
                  {t('editLotBtn')}
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowCreateLot((s) => !s)}
              >
                {t('registerNewLotBtn')}
              </button>
            </div>
          )}
        </div>

        {showCreateLot && (
          <form
            onSubmit={handleCreateLot}
            style={{
              marginTop: 18,
              paddingTop: 18,
              borderTop: '1px solid var(--border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 12,
            }}
          >
            <div>
              <div className="card-title">{t('lotCodeLabel')}</div>
              <input className="input" value={lotCode} onChange={(e) => setLotCode(e.target.value)} placeholder="LOT-05" required />
            </div>
            <div>
              <div className="card-title">{t('lotNameLabel')}</div>
              <input className="input" value={lotName} onChange={(e) => setLotName(e.target.value)} required />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div className="card-title">{t('addressLabel')}</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="input" value={lotAddress} onChange={(e) => setLotAddress(e.target.value)} required />
                <button type="button" className="btn" onClick={() => void handleGeocodeAddress()}>
                  GPS Geocode
                </button>
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div className="card-title">
                {lang === 'vi'
                  ? 'Bấm trực tiếp lên bản đồ để chọn vị trí bãi (Map Picker)'
                  : 'Click directly on the map to pick lot coordinates'}
              </div>
              <MapPicker
                lat={Number(latitude) || 10.7769}
                lng={Number(longitude) || 106.7009}
                onChange={(nextLat, nextLng) => {
                  setLatitude(String(nextLat));
                  setLongitude(String(nextLng));
                }}
              />
            </div>
            <div>
              <div className="card-title">{t('phoneLabel')}</div>
              <input className="input" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
            </div>
            <div>
              <div className="card-title">{t('latLabel')}</div>
              <input className="input" value={latitude} onChange={(e) => setLatitude(e.target.value)} required />
            </div>
            <div>
              <div className="card-title">{t('lngLabel')}</div>
              <input className="input" value={longitude} onChange={(e) => setLongitude(e.target.value)} required />
            </div>
            <div>
              <div className="card-title">{t('motoCapLabel')}</div>
              <input className="input" type="number" min="0" value={motoCap} onChange={(e) => setMotoCap(e.target.value)} />
            </div>
            <div>
              <div className="card-title">{t('carCapLabel')}</div>
              <input className="input" type="number" min="0" value={carCap} onChange={(e) => setCarCap(e.target.value)} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary">{t('submitBtn')}</button>
              <button type="button" className="btn" onClick={() => setShowCreateLot(false)}>{t('cancelBtn')}</button>
            </div>
          </form>
        )}

        {editingLot && activeLot && (
          <form
            onSubmit={handleSaveLotEdit}
            style={{
              marginTop: 18,
              paddingTop: 18,
              borderTop: '1px solid var(--border)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 12,
            }}
          >
            <div>
              <div className="card-title">{t('lotNameLabel')}</div>
              <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} required />
            </div>
            <div>
              <div className="card-title">{t('addressLabel')}</div>
              <input className="input" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} required />
            </div>
            <div>
              <div className="card-title">{t('openTimeLabel')}</div>
              <input className="input" value={editOpenTime} onChange={(e) => setEditOpenTime(e.target.value)} />
            </div>
            <div>
              <div className="card-title">{t('closeTimeLabel')}</div>
              <input className="input" value={editCloseTime} onChange={(e) => setEditCloseTime(e.target.value)} />
            </div>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary">{t('submitBtn')}</button>
              <button type="button" className="btn" onClick={() => setEditingLot(false)}>{t('cancelBtn')}</button>
            </div>
          </form>
        )}
      </div>

      {canManage && activeLot && (
        <div className="section-grid">
          <form className="card" onSubmit={handleAddZone} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ margin: 0 }}>{t('addZoneTitle')}</h3>
            <input className="input" placeholder={t('zoneNameLabel')} value={zoneName} onChange={(e) => setZoneName(e.target.value)} required />
            <input className="input" placeholder={t('zoneFloorLabel')} value={zoneFloor} onChange={(e) => setZoneFloor(e.target.value)} />
            <select className="select" value={zoneType} onChange={(e) => setZoneType(e.target.value as 'motorbike' | 'car')}>
              <option value="motorbike">{t('motorbike')}</option>
              <option value="car">{t('car')}</option>
            </select>
            <button type="submit" className="btn btn-primary">{t('addZoneTitle')}</button>
          </form>

          <form className="card" onSubmit={handleAddSlot} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ margin: 0 }}>{t('addSlotTitle')}</h3>
            <select
              className="select"
              value={newSlotZoneId || activeLot.zones?.[0]?.id || ''}
              onChange={(e) => setNewSlotZoneId(Number(e.target.value))}
            >
              {(activeLot.zones || []).map((z) => (
                <option key={z.id} value={z.id}>{z.name}</option>
              ))}
            </select>
            <input className="input" placeholder={t('slotCodeLabel')} value={newSlotCode} onChange={(e) => setNewSlotCode(e.target.value)} required />
            <select className="select" value={newSlotType} onChange={(e) => setNewSlotType(e.target.value as 'motorbike' | 'car')}>
              <option value="motorbike">{t('motorbike')}</option>
              <option value="car">{t('car')}</option>
            </select>
            <button type="submit" className="btn btn-primary">{t('addSlotTitle')}</button>
          </form>
        </div>
      )}

      {activeLot && (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>{activeLot.name} — {t('menuSlotMap')}</h3>
          <div className="slot-grid">
            {(activeLot.zones || [])
              .flatMap((z) => z.slots || [])
              .map((slot) => (
                <div key={slot.id} className="slot-tile">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{slot.slot_code}</strong>
                    <StatusBadge status={slot.status} />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                    {slot.vehicle_type === 'motorbike' ? t('motorbike') : t('car')} · {slot.device ? 'ESP32' : t('simulatedLabel')}
                  </div>
                  {canManage && (
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                      <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void handleSetSlotStatus(slot, 'available')}>
                        {t('st_available')}
                      </button>
                      <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void handleSetSlotStatus(slot, 'occupied')}>
                        {t('st_occupied')}
                      </button>
                      <button type="button" className="btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => void handleSetSlotStatus(slot, 'maintenance')}>
                        {t('st_maintenance')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
