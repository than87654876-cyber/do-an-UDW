import { StyleSheet, Text, View } from 'react-native';

import { useI18n, type MobileTranslationKey } from '@/context/i18n-context';
import type { SlotStatus } from '@/types/api';

export const SLOT_STATUS_COLORS: Record<
  SlotStatus,
  { bg: string; fg: string; border: string }
> = {
  available: { bg: '#DCFCE7', fg: '#166534', border: '#86EFAC' },
  reserved: { bg: '#FEF3C7', fg: '#92400E', border: '#FCD34D' },
  occupied: { bg: '#FEE2E2', fg: '#991B1B', border: '#FCA5A5' },
  maintenance: { bg: '#E2E8F0', fg: '#334155', border: '#CBD5E1' },
  unknown: { bg: '#F3E8FF', fg: '#6B21A8', border: '#D8B4FE' },
  unregistered: { bg: '#FFEDD5', fg: '#9A3412', border: '#FDBA74' },
};

export function SlotStatusBadge({ status }: { status: SlotStatus }) {
  const { t } = useI18n();
  const meta = SLOT_STATUS_COLORS[status] ?? SLOT_STATUS_COLORS.unknown;
  const label = t(`st_${status}` as MobileTranslationKey);

  return (
    <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: meta.border }]}>
      <Text style={[styles.text, { color: meta.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
