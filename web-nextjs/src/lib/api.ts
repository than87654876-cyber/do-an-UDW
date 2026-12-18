import { useCallback, useMemo, useSyncExternalStore } from 'react';

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE || '/api/v1').replace(/\/$/, '');
const TOKEN_KEY = 'parkingo_nextjs_token';
const FAV_KEY = 'parkingo_fav_lots';
const FAV_EVENT = 'parkingo-fav-change';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_KEY, token);
  } else {
    window.localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'same-origin',
    headers,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = payload?.message || `HTTP ${res.status}`;
    throw new ApiError(res.status, msg);
  }

  return (payload.data !== undefined ? payload.data : payload) as T;
}

export function formatDistance(distanceKm?: number | null): string {
  if (distanceKm === undefined || distanceKm === null) return '';
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(2)} km`;
}

export function buildGoogleMapsDirectionsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function subscribeFavs(cb: () => void): () => void {
  window.addEventListener('storage', cb);
  window.addEventListener(FAV_EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(FAV_EVENT, cb);
  };
}

function getFavSnapshot(): string {
  return window.localStorage.getItem(FAV_KEY) || '[]';
}

function getServerFavSnapshot(): string {
  return '[]';
}

export function useFavoriteLotIds(): {
  favoriteIds: number[];
  isFavorite: (id: number) => boolean;
  toggleFavorite: (id: number) => void;
} {
  const raw = useSyncExternalStore(subscribeFavs, getFavSnapshot, getServerFavSnapshot);
  const parsed = useMemo(() => {
    try {
      const arr = JSON.parse(raw) as unknown;
      if (Array.isArray(arr)) return arr.map(Number).filter((n) => !Number.isNaN(n));
    } catch {
      return [];
    }
    return [];
  }, [raw]);

  const isFavorite = useCallback((id: number) => parsed.includes(id), [parsed]);

  const toggleFavorite = useCallback((id: number) => {
    const cur = getFavSnapshot();
    let list: number[] = [];
    try {
      const arr = JSON.parse(cur) as unknown;
      if (Array.isArray(arr)) list = arr.map(Number).filter((n) => !Number.isNaN(n));
    } catch {
      list = [];
    }
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    window.localStorage.setItem(FAV_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(FAV_EVENT));
  }, []);

  return { favoriteIds: parsed, isFavorite, toggleFavorite };
}
