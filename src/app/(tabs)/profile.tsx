import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useI18n } from '@/context/i18n-context';

export default function ProfileScreen() {
  const { user, apiUrl, offlineDemo, updateApiUrl, logout } = useAuth();
  const { lang, setLang, t } = useI18n();
  const [urlInput, setUrlInput] = useState(apiUrl);

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(user?.name || 'P').slice(0, 1).toUpperCase()}</Text>
        </View>
        {user ? (
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user.name}</Text>
            <Text style={styles.muted}>{user.email}</Text>
            <Text style={styles.rolePill}>{user.roles.join(', ')}</Text>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{t('guestBannerTitle')}</Text>
            <Text style={styles.muted}>{t('guestBannerSub')}</Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('languageTitle')}</Text>
        <View style={styles.langRow}>
          <Pressable
            style={[styles.langOption, lang === 'vi' && styles.langOptionActive]}
            onPress={() => setLang('vi')}
          >
            <Text style={[styles.langOptionText, lang === 'vi' && styles.langOptionTextActive]}>
              {t('vietnamese')}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.langOption, lang === 'en' && styles.langOptionActive]}
            onPress={() => setLang('en')}
          >
            <Text style={[styles.langOptionText, lang === 'en' && styles.langOptionTextActive]}>
              {t('english')}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.menuCard}>
        <Pressable style={styles.menuRow} onPress={() => router.push('/(tabs)/map')}>
          <Ionicons name="map-outline" size={20} color="#0F172A" />
          <Text style={styles.menuText}>{t('tabMap')}</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </Pressable>

        <Pressable style={styles.menuRow} onPress={() => router.push('/(tabs)/notifications')}>
          <Ionicons name="notifications-outline" size={20} color="#0F172A" />
          <Text style={styles.menuText}>{t('notificationsTitle')}</Text>
          <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('apiConfigTitle')}</Text>
        <Text style={styles.muted}>
          {offlineDemo ? t('apiStatusOffline') : t('apiStatusOnline')}
        </Text>
        <TextInput
          style={styles.input}
          value={urlInput}
          onChangeText={setUrlInput}
          autoCapitalize="none"
          placeholder="http://127.0.0.1:3000/api/v1"
        />
        <Pressable
          style={styles.primaryBtn}
          onPress={() => {
            updateApiUrl(urlInput);
            Alert.alert('OK', `API URL: ${urlInput}`);
          }}
        >
          <Text style={styles.primaryBtnText}>{t('saveApiUrl')}</Text>
        </Pressable>
      </View>

      {user ? (
        <Pressable style={styles.dangerBtn} onPress={() => void logout()}>
          <Text style={styles.dangerBtnText}>{t('logout')}</Text>
        </Pressable>
      ) : (
        <Pressable style={styles.primaryBtn} onPress={() => router.push('/login')}>
          <Text style={styles.primaryBtnText}>{t('login')}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 14, gap: 14, paddingBottom: 28 },
  profileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  name: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  muted: { fontSize: 12, color: '#64748B', marginTop: 2 },
  rolePill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    fontSize: 11,
    fontWeight: '700',
    color: '#065F46',
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  langRow: { flexDirection: 'row', gap: 10 },
  langOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  langOptionActive: { backgroundColor: '#ECFDF5', borderColor: '#10B981' },
  langOptionText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  langOptionTextActive: { color: '#047857' },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  menuText: { flex: 1, fontSize: 14, fontWeight: '700', color: '#0F172A' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    fontSize: 13,
    color: '#0F172A',
  },
  primaryBtn: {
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  dangerBtn: {
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  dangerBtnText: { color: '#991B1B', fontWeight: '800', fontSize: 14 },
});
