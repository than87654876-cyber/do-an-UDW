import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';

import { useAuth } from '@/context/auth-context';
import { useI18n } from '@/context/i18n-context';

export default function LoginScreen() {
  const { login, register, apiUrl, updateApiUrl } = useAuth();
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('customer@parkingo.vn');
  const [password, setPassword] = useState('Password123!');
  const [serverUrl, setServerUrl] = useState(apiUrl);
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    setLoading(true);
    try {
      updateApiUrl(serverUrl);
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        if (!name.trim()) {
          Alert.alert('Error', t('fullName'));
          return;
        }
        await register({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          password,
        });
      }
      router.back();
    } catch (err) {
      Alert.alert('Error', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.brand}>PARKINGO</Text>
        <Text style={styles.sub}>{mode === 'login' ? t('authLoginSub') : t('authRegSub')}</Text>

        <View style={styles.switchRow}>
          <Pressable
            onPress={() => setMode('login')}
            style={[styles.switchBtn, mode === 'login' && styles.switchBtnActive]}
          >
            <Text style={[styles.switchText, mode === 'login' && styles.switchTextActive]}>{t('login')}</Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('register')}
            style={[styles.switchBtn, mode === 'register' && styles.switchBtnActive]}
          >
            <Text style={[styles.switchText, mode === 'register' && styles.switchTextActive]}>{t('register')}</Text>
          </Pressable>
        </View>

        {mode === 'register' && (
          <>
            <Text style={styles.label}>{t('fullName')}</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Nguyễn Văn A" />
            <Text style={styles.label}>{t('phone')}</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="0909xxxxxx" keyboardType="phone-pad" />
          </>
        )}

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="email@parkingo.vn"
        />

        <Text style={styles.label}>{t('password')}</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
        />

        <Pressable style={styles.primaryBtn} onPress={handleSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>{mode === 'login' ? t('login') : t('registerNow')}</Text>
          )}
        </Pressable>

        {mode === 'login' && (
          <View style={styles.demoBox}>
            <Text style={styles.demoTitle}>{t('quickDemoAccounts')}</Text>
            <View style={styles.demoRow}>
              {[
                [t('roleCustomer'), 'customer@parkingo.vn'],
                [t('roleStaff'), 'staff@parkingo.vn'],
                [t('roleOwner'), 'owner@parkingo.vn'],
                [t('roleAdmin'), 'admin@parkingo.vn'],
              ].map(([label, mail]) => (
                <Pressable
                  key={mail}
                  style={styles.demoChip}
                  onPress={() => {
                    setEmail(mail);
                    setPassword('Password123!');
                  }}
                >
                  <Text style={styles.demoChipText}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View style={styles.serverBox}>
          <Text style={styles.label}>{t('apiConfigTitle')}</Text>
          <TextInput
            style={styles.input}
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            placeholder="http://127.0.0.1:8000/api/v1"
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, backgroundColor: '#F8FAFC', justifyContent: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#E2E8F0', gap: 10 },
  brand: { fontSize: 22, fontWeight: '800', color: '#10B981' },
  sub: { fontSize: 13, color: '#64748B', marginBottom: 4 },
  switchRow: { flexDirection: 'row', backgroundColor: '#F1F5F9', borderRadius: 10, padding: 4, marginBottom: 6 },
  switchBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  switchBtnActive: { backgroundColor: '#FFFFFF' },
  switchText: { fontSize: 13, fontWeight: '600', color: '#64748B' },
  switchTextActive: { color: '#0F172A' },
  label: { fontSize: 12, fontWeight: '600', color: '#475569' },
  input: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, backgroundColor: '#F8FAFC', color: '#0F172A' },
  primaryBtn: { backgroundColor: '#10B981', borderRadius: 12, paddingVertical: 13, alignItems: 'center', marginTop: 6 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  demoBox: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 8 },
  demoTitle: { fontSize: 12, color: '#64748B' },
  demoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  demoChip: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  demoChipText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  serverBox: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', gap: 6 },
});
