import type { OpenState } from '@/types/parking';

function parseMinutes(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 24 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

/**
 * Determine whether a parking lot is currently open, closing within 30 minutes, or closed.
 */
export function getLotOpenState(
  openTime?: string | null,
  closeTime?: string | null,
  now: Date = new Date()
): OpenState {
  if (!openTime || !closeTime) return 'open';
  const start = parseMinutes(openTime);
  const end = parseMinutes(closeTime);
  if (start === null || end === null) return 'open';
  if (start === 0 && end >= 23 * 60 + 55) return 'open';

  const cur = now.getHours() * 60 + now.getMinutes();

  // Normal same-day window (e.g. 05:30 - 23:30)
  if (start < end) {
    if (cur < start || cur >= end) return 'closed';
    if (end - cur <= 30) return 'closing_soon';
    return 'open';
  }

  // Overnight window (e.g. 18:00 - 06:00)
  const isOpen = cur >= start || cur < end;
  if (!isOpen) return 'closed';
  const remaining = cur < end ? end - cur : 24 * 60 - cur + end;
  return remaining <= 30 ? 'closing_soon' : 'open';
}
