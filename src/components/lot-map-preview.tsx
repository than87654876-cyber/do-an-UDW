import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { buildLeafletShellHtml, serializeMapPayload } from '@/components/leaflet-map-html';
import { useI18n } from '@/context/i18n-context';
import type { ParkingLot } from '@/types/api';

interface LotMapPreviewProps {
  lots: ParkingLot[];
  userCoords: { latitude: number; longitude: number } | null;
  radiusKm?: number;
  onSelectLot: (lot: ParkingLot) => void;
  height?: number;
}

export function LotMapPreview({
  lots,
  userCoords,
  radiusKm = 5,
  onSelectLot,
  height = 340,
}: LotMapPreviewProps) {
  const { t } = useI18n();
  const centerLat = userCoords?.latitude ?? lots[0]?.latitude ?? 10.7731;
  const centerLng = userCoords?.longitude ?? lots[0]?.longitude ?? 106.7009;

  const webViewRef = useRef<ComponentRef<typeof WebView>>(null);
  const [initialHtml] = useState(() =>
    buildLeafletShellHtml(serializeMapPayload({ lots, userCoords, radiusKm }))
  );

  useEffect(() => {
    const payload = serializeMapPayload({ lots, userCoords, radiusKm });
    const safeJson = JSON.stringify(payload).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    webViewRef.current?.injectJavaScript(
      `window.__parkingoUpdate && window.__parkingoUpdate(JSON.parse('${safeJson}')); true;`
    );
  }, [lots, userCoords, radiusKm]);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.headerTitle}>{t('mapTitle')}</Text>
        <Text style={styles.coordsText}>
          GPS: {centerLat.toFixed(4)}, {centerLng.toFixed(4)}
        </Text>
      </View>

      <View style={[styles.canvas, { height }]}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html: initialHtml }}
          javaScriptEnabled
          domStorageEnabled
          style={{ flex: 1 }}
          onMessage={(event: WebViewMessageEvent) => {
            try {
              const parsed = JSON.parse(event.nativeEvent.data) as { type?: string; id?: number };
              if (parsed.type === 'selectLot' && parsed.id !== undefined) {
                const found = lots.find((l) => l.id === parsed.id);
                if (found) onSelectLot(found);
              }
            } catch {
              // Ignore malformed message
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  coordsText: {
    fontSize: 11,
    color: '#64748B',
  },
  canvas: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
});
