'use client';

import { useI18n, type WebTranslationKey } from '@/context/i18n-context';
import type { FreshnessLevel, SlotStatus } from '@/types/parking';

export function StatusBadge({ status }: { status: SlotStatus | string }) {
  const { t } = useI18n();
  const key = `st_${status}` as WebTranslationKey;
  const label = t(key) || status;
  return <span className={`badge badge-${status}`}>{label}</span>;
}

export function FreshnessBadge({
  level = 'fresh',
  lastUpdatedAt,
}: {
  level?: FreshnessLevel;
  lastUpdatedAt?: string | null;
}) {
  const { lang, t } = useI18n();
  const labelMap: Record<FreshnessLevel, string> = {
    fresh: t('freshFresh'),
    aging: t('freshAging'),
    stale: t('freshStale'),
    unknown: t('freshUnknown'),
  };

  const cls = level === 'unknown' ? 'badge-unknown' : `badge-${level}`;
  const timeText = lastUpdatedAt
    ? new Date(lastUpdatedAt).toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US')
    : '';

  return (
    <span className={`badge ${cls}`} title={timeText}>
      {labelMap[level]}
      {timeText ? ` · ${timeText}` : ''}
    </span>
  );
}
