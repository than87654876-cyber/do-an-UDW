import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useI18n } from '@/context/i18n-context';
import { parkingoApi } from '@/services/api';
import type { NotificationItem, ParkingLot } from '@/types/api';

export default function NotificationsScreen() {
  const { user } = useAuth();
  const { lang, t } = useI18n();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [lots, setLots] = useState<ParkingLot[]>([]);

  useFocusEffect(
    useCallback(() => {
      parkingoApi
        .getNearbyLots({ lat: 10.7731, lng: 106.7009, radius: 10 })
        .then(setLots)
        .catch(() => setLots([]));

      if (user) {
        parkingoApi
          .getNotifications()
          .then((list) => setNotifications(list.filter((n) => n.type !== 'payment')))
          .catch(() => setNotifications([]));
      }
    }, [user])
  );

  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.groupHeader}>{t('liveAlertsTitle')}</Text>
      {lots.slice(0, 4).map((lot) => (
        <Pressable key={lot.id} style={styles.notifCard} onPress={() => router.push(`/lot/${lot.id}`)}>
          <View style={styles.notifIcon}>
            <Ionicons name="car-sport" size={20} color="#10B981" />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.notifTitle}>{lot.name}</Text>
            <Text style={styles.muted}>
              {t('availableShort')} {lot.available_count ?? 0}/{lot.total_slots ?? 0} {t('spotsLeft')} · {lot.distance_km ?? 0.5} km
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </Pressable>
      ))}

      {user && (
        <>
          <Text style={styles.groupHeader}>{t('today')}</Text>
          {notifications.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>{t('noNotifications')}</Text>
            </View>
          ) : (
            notifications.map((n) => (
              <View key={n.id} style={styles.notifCard}>
                <View style={styles.notifIcon}>
                  <Ionicons name="notifications" size={20} color="#10B981" />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.notifTitle}>{n.title}</Text>
                  <Text style={styles.muted}>{n.message}</Text>
                  <Text style={styles.timeText}>
                    {new Date(n.created_at).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
              </View>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, gap: 10, paddingBottom: 28 },
  groupHeader: { fontSize: 13, fontWeight: '800', color: '#475569', textTransform: 'uppercase', marginTop: 4 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E2E8F0' },
  notifCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  notifIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  muted: { fontSize: 12, color: '#64748B' },
  timeText: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
});
