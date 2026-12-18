import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useI18n } from '@/context/i18n-context';
import { parkingoApi } from '@/services/api';
import type { ParkingLot } from '@/types/api';

export default function HomeScreen() {
  const { user, offlineDemo, syncDemoFlag } = useAuth();
  const { lang, setLang, t } = useI18n();
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);

  useEffect(() => {
    let mounted = true;
    Location.requestForegroundPermissionsAsync()
      .then(async (perm) => {
        if (perm.status === 'granted') {
          const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          if (mounted) {
            setCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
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
        radius: 25,
        q: search.trim(),
      })
      .then((data) => {
        if (!active) return;
        setLots(data);
        syncDemoFlag();
      })
      .catch(() => undefined)
      .finally(() => {
        if (!active) return;
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      active = false;
    };
  }, [coords?.latitude, coords?.longitude, search, refreshKey, syncDemoFlag]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.page}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              setRefreshKey((k) => k + 1);
            }}
          />
        }
      >
        <View style={styles.topHeader}>
          <View style={styles.userRow}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(user?.name || 'P').slice(0, 1).toUpperCase()}</Text>
            </View>
            <View>
              <Text style={styles.helloText}>{t('hello')}</Text>
              <Text style={styles.userName}>{user?.name || t('guestName')}</Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <View style={styles.langToggle}>
              <Pressable
                style={[styles.langBtn, lang === 'vi' && styles.langBtnActive]}
                onPress={() => setLang('vi')}
              >
                <Text style={[styles.langText, lang === 'vi' && styles.langTextActive]}>VI</Text>
              </Pressable>
              <Pressable
                style={[styles.langBtn, lang === 'en' && styles.langBtnActive]}
                onPress={() => setLang('en')}
              >
                <Text style={[styles.langText, lang === 'en' && styles.langTextActive]}>EN</Text>
              </Pressable>
            </View>

            <Pressable style={styles.bellBtn} onPress={() => router.push('/(tabs)/notifications')}>
              <Ionicons name="notifications-outline" size={20} color="#0F172A" />
            </Pressable>
          </View>
        </View>

        {offlineDemo && (
          <View style={styles.demoBanner}>
            <Ionicons name="cloud-offline-outline" size={16} color="#92400E" />
            <Text style={styles.demoBannerText}>{t('offlineBanner')}</Text>
          </View>
        )}

        <Pressable style={styles.heroCard} onPress={() => router.push('/(tabs)/map')}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.heroBrand}>{t('heroBrand')}</Text>
            <Text style={styles.heroTagline}>{t('heroTagline')}</Text>
            <View style={styles.heroCta}>
              <Text style={styles.heroCtaText}>{t('heroAction')}</Text>
              <Ionicons name="arrow-forward" size={14} color="#064E3B" />
            </View>
          </View>
          <View style={styles.heroIconWrap}>
            <Ionicons name="navigate" size={40} color="#34D399" />
          </View>
        </Pressable>

        <View style={styles.freeNoticeCard}>
          <Ionicons name="information-circle-outline" size={18} color="#1D4ED8" />
          <Text style={styles.freeNoticeText}>{t('freeNotice')}</Text>
        </View>

        <View style={styles.searchRow}>
          <Ionicons name="search" size={18} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder={t('searchPlaceholder')}
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
          />
        </View>

        <View style={styles.quickRow}>
          <Pressable style={styles.quickCard} onPress={() => router.push('/(tabs)/map')}>
            <Ionicons name="navigate-outline" size={22} color="#10B981" />
            <Text style={styles.quickText}>{t('quickNearest')}</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/(tabs)/map')}>
            <Ionicons name="bicycle-outline" size={22} color="#0284C7" />
            <Text style={styles.quickText}>{t('quickMotorbike')}</Text>
          </Pressable>
          <Pressable style={styles.quickCard} onPress={() => router.push('/(tabs)/map')}>
            <Ionicons name="car-outline" size={22} color="#0F172A" />
            <Text style={styles.quickText}>{t('quickCar')}</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>{t('nearbyLots')}</Text>
          <Pressable onPress={() => router.push('/(tabs)/map')}>
            <Text style={styles.seeAll}>{t('seeAll')} →</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color="#10B981" style={{ marginTop: 20 }} />
        ) : lots.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.muted}>{t('noLotsFound')}</Text>
          </View>
        ) : (
          lots.map((lot) => {
            const avail = lot.available_count ?? 0;
            return (
              <Pressable key={lot.id} style={styles.lotCard} onPress={() => router.push(`/lot/${lot.id}`)}>
                <View style={styles.lotThumb}>
                  <Text style={styles.lotThumbText}>P</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.lotName}>{lot.name}</Text>
                  <Text style={styles.muted} numberOfLines={1}>
                    {lot.address}
                  </Text>
                  <View style={styles.lotBottomRow}>
                    <View style={[styles.availPill, avail === 0 && styles.fullPill]}>
                      <Text style={[styles.availText, avail === 0 && styles.fullText]}>
                        {t('availableShort')} {avail}/{lot.total_slots ?? 0} {t('spotsLeft')}
                      </Text>
                    </View>
                    <Text style={styles.metaText}>
                      {lot.distance_km ?? 0.5} km · {lot.open_time}–{lot.close_time}
                    </Text>
                  </View>
                </View>
                <Pressable
                  style={styles.dirBtn}
                  onPress={(e) => {
                    e.stopPropagation();
                    void Linking.openURL(
                      `https://www.google.com/maps/dir/?api=1&destination=${lot.latitude},${lot.longitude}`
                    );
                  }}
                >
                  <Ionicons name="navigate" size={18} color="#047857" />
                </Pressable>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F8FAFC' },
  page: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  topHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontWeight: '800', fontSize: 17 },
  helloText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  userName: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  langToggle: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    padding: 3,
  },
  langBtn: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  langBtnActive: { backgroundColor: '#FFFFFF' },
  langText: { fontSize: 11, fontWeight: '800', color: '#64748B' },
  langTextActive: { color: '#0F172A' },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
    borderWidth: 1,
    padding: 10,
    borderRadius: 12,
  },
  demoBannerText: { flex: 1, fontSize: 12, color: '#92400E', fontWeight: '600' },
  heroCard: {
    backgroundColor: '#0F172A',
    borderRadius: 18,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroBrand: { color: '#34D399', fontSize: 12, fontWeight: '900', letterSpacing: 1 },
  heroTagline: { color: '#FFFFFF', fontSize: 20, fontWeight: '800', lineHeight: 26 },
  heroCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#34D399',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 4,
  },
  heroCtaText: { color: '#064E3B', fontSize: 12, fontWeight: '800' },
  heroIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: 'rgba(16,185,129,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  freeNoticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 10,
  },
  freeNoticeText: { flex: 1, fontSize: 12, color: '#1E3A8A', lineHeight: 17, fontWeight: '600' },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 11, fontSize: 14, color: '#0F172A' },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickText: { fontSize: 12, fontWeight: '700', color: '#0F172A', textAlign: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  seeAll: { fontSize: 13, fontWeight: '700', color: '#10B981' },
  lotCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  lotThumb: {
    width: 50,
    height: 50,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lotThumbText: { fontSize: 20, fontWeight: '900', color: '#10B981' },
  lotName: { fontSize: 14.5, fontWeight: '700', color: '#0F172A' },
  muted: { fontSize: 12, color: '#64748B' },
  lotBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, flexWrap: 'wrap', gap: 6 },
  availPill: { backgroundColor: '#DCFCE7', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  fullPill: { backgroundColor: '#FEE2E2' },
  availText: { fontSize: 11, fontWeight: '800', color: '#166534' },
  fullText: { color: '#991B1B' },
  metaText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  dirBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 20, alignItems: 'center' },
});
