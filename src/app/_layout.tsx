import { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { AuthProvider } from '@/context/auth-context';
import { I18nProvider, useI18n } from '@/context/i18n-context';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function AppNavigator() {
  const { t } = useI18n();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#FFFFFF' },
        headerTintColor: '#0F172A',
        headerTitleStyle: { fontWeight: '800' },
        headerShadowVisible: false,
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ title: t('authModalTitle'), presentation: 'modal' }} />
      <Stack.Screen name="lot/[id]" options={{ title: t('lotDetailTitle') }} />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  return (
    <I18nProvider>
      <AuthProvider>
        <AppNavigator />
      </AuthProvider>
    </I18nProvider>
  );
}
