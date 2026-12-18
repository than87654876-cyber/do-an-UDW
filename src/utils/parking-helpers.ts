import { useCallback, useState } from 'react';
import { Platform } from 'react-native';

import type { OpenState } from '@/types/api';

const FAV_KEY = 'parkingo_mobile_favs';
let memoryFavs: number[] = [];

function parseMinutes(hhmm: string): number | null {
  const m = hhmm.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 24 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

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
  if (start < end) {
    if (cur < start || cur >= end) return 'closed';
    if (end - cur <= 30) return 'closing_soon';
    return 'open';
  }

  const isOpen = cur >= start || cur < end;
  if (!isOpen) return 'closed';
  const remaining = cur < end ? end - cur : 24 * 60 - cur + end;
  return remaining <= 30 ? 'closing_soon' : 'open';
}

function readFavorites(): number[] {
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(FAV_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) return parsed.map(Number).filter((n) => !Number.isNaN(n));
      }
    } catch {
      return [];
    }
  }
  return memoryFavs;
}

function writeFavorites(ids: number[]): void {
  memoryFavs = ids;
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(ids));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function useFavoriteLots() {
  const [favoriteIds, setFavoriteIds] = useState<number[]>(() => readFavorites());

  const isFavorite = useCallback((id: number) => favoriteIds.includes(id), [favoriteIds]);

  const toggleFavorite = useCallback((id: number) => {
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      writeFavorites(next);
      return next;
    });
  }, []);

  return { favoriteIds, isFavorite, toggleFavorite };
}
