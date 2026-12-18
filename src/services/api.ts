import { Platform } from 'react-native';

import { DEMO_USERS, demoLots, demoNotifications } from './demo-fallback';
import type { NotificationItem, ParkingLot, User, VehicleType } from '@/types/api';

function getDefaultBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000/api/v1';
  }
  return 'http://127.0.0.1:3000/api/v1';
}

let apiBaseUrl = getDefaultBaseUrl();
let authToken: string | null = null;
let offlineDemoActive = false;
let offlineDemoUser: User | null = null;

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

export function setApiBaseUrl(url: string): void {
  apiBaseUrl = url.trim().replace(/\/$/, '');
}

export function isOfflineDemoMode(): boolean {
  return offlineDemoActive;
}

export function setAuthToken(token: string | null): void {
  authToken = token;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }

    const res = await fetch(`${apiBaseUrl}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json?.message || `Lỗi máy chủ (${res.status})`);
    }
    offlineDemoActive = false;
    return (json.data !== undefined ? json.data : json) as T;
  } finally {
    clearTimeout(timer);
  }
}

function isNetworkFailure(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === 'AbortError' ||
    err.message.includes('Network request failed') ||
    err.message.includes('Failed to fetch') ||
    err.message.includes('fetch')
  );
}

export const parkingoApi = {
  async login(email: string, password: string): Promise<{ token: string; user: User }> {
    try {
      const res = await request<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      authToken = res.token;
      offlineDemoActive = false;
      return res;
    } catch (err) {
      if (isNetworkFailure(err) && DEMO_USERS[email.toLowerCase()] && password === 'Password123!') {
        offlineDemoActive = true;
        offlineDemoUser = DEMO_USERS[email.toLowerCase()];
        authToken = 'demo-offline-token';
        return { token: authToken, user: offlineDemoUser };
      }
      throw err;
    }
  },

  async register(payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }): Promise<{ token: string; user: User }> {
    try {
      const res = await request<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      authToken = res.token;
      offlineDemoActive = false;
      return res;
    } catch (err) {
      if (isNetworkFailure(err)) {
        offlineDemoActive = true;
        offlineDemoUser = {
          id: 99,
          name: payload.name,
          email: payload.email,
          phone: payload.phone ?? null,
          status: 'active',
          roles: ['customer'],
        };
        authToken = 'demo-offline-token';
        return { token: authToken, user: offlineDemoUser };
      }
      throw err;
    }
  },

  async logout(): Promise<void> {
    if (!offlineDemoActive && authToken) {
      await request('/auth/logout', { method: 'POST' }).catch(() => undefined);
    }
    authToken = null;
    offlineDemoUser = null;
  },

  async getNearbyLots(params?: {
    lat?: number;
    lng?: number;
    radius?: number;
    vehicle_type?: VehicleType | '';
    q?: string;
    include_osm?: boolean;
  }): Promise<ParkingLot[]> {
    const query = new URLSearchParams();
    if (params?.lat !== undefined) query.set('lat', String(params.lat));
    if (params?.lng !== undefined) query.set('lng', String(params.lng));
    if (params?.radius) query.set('radius', String(params.radius));
    if (params?.vehicle_type) query.set('vehicle_type', params.vehicle_type);
    if (params?.q) query.set('q', params.q);
    if (params?.include_osm) query.set('include_osm', '1');

    try {
      return await request<ParkingLot[]>(`/parking-lots/nearby?${query.toString()}`);
    } catch (err) {
      if (isNetworkFailure(err)) {
        offlineDemoActive = true;
        return demoLots.filter((lot) => {
          if (
            params?.q &&
            !lot.name.toLowerCase().includes(params.q.toLowerCase()) &&
            !lot.address.toLowerCase().includes(params.q.toLowerCase())
          ) {
            return false;
          }
          return true;
        });
      }
      throw err;
    }
  },

  async geocodeAddress(q: string): Promise<{ lat: number; lng: number; display_name: string }> {
    return request<{ lat: number; lng: number; display_name: string }>(
      `/parking-lots/geocode?q=${encodeURIComponent(q.trim())}`
    );
  },

  async getLotDetail(id: number): Promise<ParkingLot> {
    try {
      return await request<ParkingLot>(`/parking-lots/${id}`);
    } catch (err) {
      if (isNetworkFailure(err)) {
        offlineDemoActive = true;
        const found = demoLots.find((l) => l.id === id);
        if (found) return found;
      }
      throw err;
    }
  },

  async getNotifications(): Promise<NotificationItem[]> {
    if (offlineDemoActive) return [...demoNotifications];
    return request<NotificationItem[]>('/notifications');
  },
};
