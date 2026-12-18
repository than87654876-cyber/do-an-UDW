import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { router } from 'expo-router';

import { LotMapPreview } from '@/components/lot-map-preview';
import { useI18n } from '@/context/i18n-context';
import { parkingoApi } from '@/services/api';
import type { ParkingLot, VehicleType } from '@/types/api';
import { getLotOpenState, useFavoriteLots } from '@/utils/parking-helpers';

export default function MapSearchScreen() {
  const { lang, t } = useI18n();
  const { favoriteIds, isFavorite, toggleFavorite } = useFavoriteLots();
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [addressQuery, setAddressQuery] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [locationLabel, setLocationLabel] = useState('');
  const [vehicleFilter, setVehicleFilter] = useState<VehicleType | ''>('');
  const [radiusKm, setRadiusKm] = useState<number>(10);
  const [includeOsm, setIncludeOsm] = useState<boolean>(true);
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'gps' | 'sample'>('sample');

  useEffect(() => {
    let mounted = true;
    Location.requestForegroundPermissionsAsync()
      .then(async (perm) => {
        if (perm.status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (mounted) {
            setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
            setGpsStatus('gps');
          }
        }
      })
      .catch(() => undefined);
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    parkingoApi
      .getNearbyLots({
        lat: coords?.latitude ?? 10.7731,
        lng: coords?.longitude ?? 106.7009,
        radius: radiusKm,
        vehicle_type: vehicleFilter,
        include_osm: includeOsm,
        q: search.trim(),
      })
      .then((data) => {
        if (active) setLots(data);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [coords?.latitude, coords?.longitude, radiusKm, vehicleFilter, includeOsm, search]);

  async function handleGeocodeAddress() {
    if (!addressQuery.trim()) return;
    setGeocoding(true);
    try {
      const geo = await parkingoApi.geocodeAddress(addressQuery.trim());
      setCoords({ latitude: geo.lat, longitude: geo.lng });
      setLocationLabel(geo.display_name);
      setGpsStatus('gps');
    } catch (err) {
      Alert.alert('Geocode', (err as Error).message);
    } finally {
      setGeocoding(false);
    }
  }

  function openDirections(lot: ParkingLot) {
    void Linking.openURL(
      `https://www.google.com/maps/dir/?api=1&destination=${lot.latitude},${lot.longitude}`
    );
  }

  function handleSelectLot(lot: ParkingLot) {
    if (lot.source === 'osm') {
      openDirections(lot);
      return;
    }
    router.push(`/lot/${lot.id}`);
  }

  const visibleLots = onlyFavorites ? lots.filter((l) => isFavorite(l.id)) : lots;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.geocodeRow}>
        <View style={[styles.searchRow, { flex: 1 }]}>
          <Ionicons name="location-outline" size={18} color="#2563EB" />
          <TextInput
            style={styles.searchInput}
            placeholder={lang === 'vi' ? 'Nhập đường, quận (VD: Quận 1)...' : 'Enter street or district...'}
            value={addressQuery}
            onChangeText={setAddressQuery}
            onSubmitEditing={() => void handleGeocodeAddress()}
          />
        </View>
        <Pressable style={styles.goBtn} onPress={() => void handleGeocodeAddress()} disabled={geocoding}>
          <Text style={styles.goBtnText}>{geocoding ? '...' : lang === 'vi' ? 'Đi tới' : 'Go'}</Text>
        </Pressable>
      </View>

      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder={t('searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <View style={styles.filterRow}>
        {[
          ['', t('allTypes')],
          ['motorbike', t('motorbike')],
          ['car', t('car')],
        ].map(([val, label]) => (
          <Pressable
            key={label}
            style={[styles.chip, vehicleFilter === val && styles.chipActive]}
            onPress={() => setVehicleFilter(val as VehicleType | '')}
          >
            <Text style={[styles.chipText, vehicleFilter === val && styles.chipTextActive]}>{label}</Text>
          </Pressable>
        ))}

        {[5, 10, 25].map((r) => (
          <Pressable
            key={r}
            style={[styles.chip, radiusKm === r && styles.chipActive]}
            onPress={() => setRadiusKm(r)}
          >
            <Text style={[styles.chipText, radiusKm === r && styles.chipTextActive]}>
              {t('within')} {r} km
            </Text>
          </Pressable>
        ))}

        <Pressable
          style={[styles.chip, includeOsm && styles.chipActive]}
          onPress={() => setIncludeOsm((v) => !v)}
        >
          <Text style={[styles.chipText, includeOsm && styles.chipTextActive]}>OpenStreetMap</Text>
        </Pressable>

        <Pressable
          style={[styles.chip, onlyFavorites && styles.chipActive]}
          onPress={() => setOnlyFavorites((v) => !v)}
        >
          <Text style={[styles.chipText, onlyFavorites && styles.chipTextActive]}>
            ★ {lang === 'vi' ? `Yêu thích (${favoriteIds.length})` : `Saved (${favoriteIds.length})`}
          </Text>
        </Pressable>
      </View>

      <LotMapPreview
        lots={visibleLots}
        userCoords={coords}
        radiusKm={radiusKm}
        height={340}
        onSelectLot={handleSelectLot}
      />

      <Text style={styles.gpsCaption}>
        {locationLabel || (gpsStatus === 'gps' ? t('gpsActive') : t('gpsSample'))}
      </Text>

      <Text style={styles.sectionTitle}>
        {t('nearbyLots')} ({visibleLots.length})
      </Text>

      {loading ? (
        <ActivityIndicator size="large" color="#10B981" style={{ marginTop: 16 }} />
      ) : (
        visibleLots.map((lot) => {
          const isOsm = lot.source === 'osm';
          const avail = lot.available_count ?? 0;
          const openState = getLotOpenState(lot.open_time, lot.close_time);
          const fav = isFavorite(lot.id);

          return (
            <Pressable key={lot.id} style={styles.lotCard} onPress={() => handleSelectLot(lot)}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.lotName}>{lot.name}</Text>
                  <Text style={styles.muted}>{lot.address}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Pressable
                    style={styles.favBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      toggleFavorite(lot.id);
                    }}
                  >
                    <Ionicons
                      name={fav ? 'star' : 'star-outline'}
                      size={16}
                      color={fav ? '#D97706' : '#64748B'}
                    />
                  </Pressable>
                  {isOsm ? (
                    <View style={styles.osmPill}>
                      <Text style={styles.osmPillText}>OpenStreetMap</Text>
                    </View>
                  ) : (
                    <View style={[styles.availPill, avail === 0 && styles.fullPill]}>
                      <Text style={[styles.availText, avail === 0 && styles.fullText]}>
                        {avail}/{lot.total_slots ?? 0} {t('spotsLeft')}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
              <View style={styles.metaRow}>
                <Text style={styles.metaText}>{lot.distance_km ?? 0.5} km</Text>
                {!isOsm && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.metaText}>
                      {t('openHours')}: {lot.open_time}–{lot.close_time}
                    </Text>
                    <Text
                      style={[
                        styles.openBadge,
                        openState === 'closed'
                          ? styles.openBadgeClosed
                          : openState === 'closing_soon'
                            ? styles.openBadgeWarn
                            : styles.openBadgeOpen,
                      ]}
                    >
                      {openState === 'open'
                        ? lang === 'vi'
                          ? 'Đang mở'
                          : 'Open'
                        : openState === 'closing_soon'
                          ? lang === 'vi'
                            ? 'Sắp đóng'
                            : 'Closing'
                          : lang === 'vi'
                            ? 'Đã đóng'
                            : 'Closed'}
                    </Text>
                  </View>
                )}
                <Pressable
                  style={styles.dirChip}
                  onPress={(e) => {
                    e.stopPropagation();
                    openDirections(lot);
                  }}
                >
                  <Ionicons name="navigate" size={13} color="#047857" />
                  <Text style={styles.dirChipText}>{t('directionsShort')}</Text>
                </Pressable>
              </View>
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, gap: 12, paddingBottom: 28 },
  geocodeRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  goBtn: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
  },
  goBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: '#0F172A' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chipActive: { backgroundColor: '#10B981', borderColor: '#10B981' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#FFFFFF' },
  gpsCaption: { fontSize: 11, color: '#64748B', marginTop: -4 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  lotCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  lotName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  muted: { fontSize: 12, color: '#64748B', marginTop: 2 },
  favBtn: { padding: 4 },
  availPill: { backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  fullPill: { backgroundColor: '#FEE2E2' },
  availText: { fontSize: 12, fontWeight: '800', color: '#166534' },
  fullText: { color: '#991B1B' },
  osmPill: { backgroundColor: '#EDE9FE', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  osmPillText: { fontSize: 11, fontWeight: '800', color: '#5B21B6' },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  metaText: { fontSize: 12, color: '#475569', fontWeight: '600' },
  openBadge: { fontSize: 10.5, fontWeight: '800', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  openBadgeOpen: { backgroundColor: '#DCFCE7', color: '#166534' },
  openBadgeWarn: { backgroundColor: '#FEF3C7', color: '#92400E' },
  openBadgeClosed: { backgroundColor: '#FEE2E2', color: '#991B1B' },
  dirChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  dirChipText: { fontSize: 12, fontWeight: '700', color: '#047857' },
});
