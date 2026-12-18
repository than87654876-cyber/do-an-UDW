import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';

import { SLOT_STATUS_COLORS, SlotStatusBadge } from '@/components/slot-status-badge';
import { useI18n, type MobileTranslationKey } from '@/context/i18n-context';
import { parkingoApi } from '@/services/api';
import type { ParkingLot, SlotStatus } from '@/types/api';
import { getLotOpenState, useFavoriteLots } from '@/utils/parking-helpers';

export default function LotDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { lang, t } = useI18n();
  const { isFavorite, toggleFavorite } = useFavoriteLots();
  const [lot, setLot] = useState<ParkingLot | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const lotData = await parkingoApi.getLotDetail(Number(id));
      setLot(lotData);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [load]);

  if (loading || !lot) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  const allSlots = (lot.zones || []).flatMap((z) => z.slots || []);
  const availCount = allSlots.filter((s) => s.status === 'available').length;
  const activeZone = lot.zones?.find((z) => z.id === selectedZoneId) ?? lot.zones?.[0];
  const openState = getLotOpenState(lot.open_time, lot.close_time);
  const fav = isFavorite(lot.id);

  function openDirections() {
    if (!lot) return;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lot.latitude},${lot.longitude}`;
    void Linking.openURL(url);
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.lotTitle}>{lot.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pressable onPress={() => toggleFavorite(lot.id)} style={{ padding: 4 }}>
              <Ionicons name={fav ? 'star' : 'star-outline'} size={20} color={fav ? '#D97706' : '#64748B'} />
            </Pressable>
            <View
              style={[
                styles.openPill,
                openState === 'closed'
                  ? { backgroundColor: '#FEE2E2' }
                  : openState === 'closing_soon'
                    ? { backgroundColor: '#FEF3C7' }
                    : undefined,
              ]}
            >
              <Text
                style={[
                  styles.openPillText,
                  openState === 'closed'
                    ? { color: '#991B1B' }
                    : openState === 'closing_soon'
                      ? { color: '#92400E' }
                      : undefined,
                ]}
              >
                {openState === 'open'
                  ? t('operatingStatus')
                  : openState === 'closing_soon'
                    ? lang === 'vi'
                      ? 'Sắp đóng'
                      : 'Closing soon'
                    : lang === 'vi'
                      ? 'Đã đóng'
                      : 'Closed'}
              </Text>
            </View>
          </View>
        </View>
        <Text style={styles.muted}>{lot.address}</Text>

        <View style={styles.availBanner}>
          <Ionicons name="car-sport" size={22} color="#047857" />
          <View style={{ flex: 1 }}>
            <Text style={styles.availBannerTitle}>
              {t('availableShort')} {availCount}/{allSlots.length} {t('spotsLeft')}
            </Text>
            <Text style={styles.availBannerSub}>{t('updatedRealtime')}</Text>
          </View>
        </View>

        <Text style={styles.muted}>
          {t('openHours')}: {lot.open_time} – {lot.close_time}
        </Text>

        <View style={styles.freeNoticeBox}>
          <Ionicons name="information-circle-outline" size={18} color="#1D4ED8" />
          <Text style={styles.freeNoticeText}>{t('freeNotice')}</Text>
        </View>

        <Pressable style={styles.directionsBtn} onPress={openDirections}>
          <Ionicons name="navigate" size={18} color="#FFFFFF" />
          <Text style={styles.directionsBtnText}>{t('directions')}</Text>
        </Pressable>

        <Text style={[styles.subTitle, { marginTop: 6 }]}>{t('amenities')}</Text>
        <View style={styles.amenitiesRow}>
          {[
            ['videocam-outline', t('amenityCamera')],
            ['shield-checkmark-outline', t('amenitySecurity')],
            ['water-outline', t('amenityRestroom')],
            ['flash-outline', t('amenityEv')],
          ].map(([icon, label]) => (
            <View key={label} style={styles.amenityItem}>
              <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={18} color="#0F172A" />
              <Text style={styles.amenityText}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.subTitle}>{t('selectSpotTitle')}</Text>

        <View style={styles.legendRow}>
          {(['available', 'occupied', 'maintenance', 'unknown'] as SlotStatus[]).map((st) => (
            <SlotStatusBadge key={st} status={st} />
          ))}
        </View>

        <View style={styles.zoneTabs}>
          {lot.zones?.map((z) => {
            const active = activeZone?.id === z.id;
            return (
              <Pressable
                key={z.id}
                style={[styles.zoneTab, active && styles.zoneTabActive]}
                onPress={() => setSelectedZoneId(z.id)}
              >
                <Text style={[styles.zoneTabText, active && styles.zoneTabTextActive]}>{z.name}</Text>
              </Pressable>
            );
          })}
        </View>

        {activeZone && (
          <View style={styles.slotGrid}>
            {activeZone.slots?.map((slot) => {
              const meta = SLOT_STATUS_COLORS[slot.status] ?? SLOT_STATUS_COLORS.unknown;
              const statusLabel = t(`st_${slot.status}` as MobileTranslationKey);

              return (
                <View
                  key={slot.id}
                  style={[
                    styles.slotBox,
                    { backgroundColor: meta.bg, borderColor: meta.border },
                  ]}
                >
                  <Ionicons
                    name={slot.vehicle_type === 'motorbike' ? 'bicycle-outline' : 'car-outline'}
                    size={18}
                    color={meta.fg}
                  />
                  <Text style={[styles.slotCode, { color: meta.fg }]}>{slot.slot_code}</Text>
                  <Text style={[styles.slotState, { color: meta.fg }]}>{statusLabel}</Text>
                  <Text style={styles.slotIoT}>{slot.device ? 'ESP32' : t('simulated')}</Text>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  lotTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: '#0F172A' },
  openPill: { backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  openPillText: { fontSize: 11, fontWeight: '800', color: '#166534' },
  muted: { fontSize: 12, color: '#64748B' },
  availBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 12,
    padding: 12,
    marginVertical: 4,
  },
  availBannerTitle: { fontSize: 15, fontWeight: '800', color: '#047857' },
  availBannerSub: { fontSize: 11, color: '#059669' },
  freeNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    padding: 10,
  },
  freeNoticeText: { flex: 1, fontSize: 12, color: '#1E3A8A', lineHeight: 17, fontWeight: '600' },
  directionsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 13,
    marginTop: 4,
  },
  directionsBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  subTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  amenitiesRow: { flexDirection: 'row', gap: 8 },
  amenityItem: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  amenityText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  zoneTabs: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  zoneTab: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: '#F1F5F9' },
  zoneTabActive: { backgroundColor: '#0F172A' },
  zoneTabText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  zoneTabTextActive: { color: '#FFFFFF' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  slotBox: { width: '30%', minWidth: 96, borderRadius: 12, borderWidth: 1.5, padding: 10, alignItems: 'center', gap: 2 },
  slotCode: { fontSize: 15, fontWeight: '800' },
  slotState: { fontSize: 11, fontWeight: '700' },
  slotIoT: { fontSize: 10, color: '#475569' },
});
