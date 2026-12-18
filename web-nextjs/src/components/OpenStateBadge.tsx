'use client';

import { useI18n } from '@/context/i18n-context';
import { getLotOpenState } from '@/lib/parking-hours';

export function OpenStateBadge({
  openTime,
  closeTime,
}: {
  openTime?: string | null;
  closeTime?: string | null;
}) {
  const { lang } = useI18n();
  const state = getLotOpenState(openTime, closeTime);

  const label =
    state === 'open'
      ? lang === 'vi'
        ? 'Đang mở'
        : 'Open now'
      : state === 'closing_soon'
        ? lang === 'vi'
          ? 'Sắp đóng cửa'
          : 'Closing soon'
        : lang === 'vi'
          ? 'Đã đóng cửa'
          : 'Closed';

  const cls =
    state === 'open'
      ? 'badge-available'
      : state === 'closing_soon'
        ? 'badge-pending'
        : 'badge-occupied';

  return <span className={`badge ${cls}`}>{label}</span>;
}
