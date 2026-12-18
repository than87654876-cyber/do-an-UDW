import React, { createContext, useCallback, useContext, useState } from 'react';

import {
  getApiBaseUrl,
  isOfflineDemoMode,
  parkingoApi,
  setApiBaseUrl,
} from '@/services/api';
import type { User } from '@/types/api';

interface AuthContextValue {
  user: User | null;
  apiUrl: string;
  offlineDemo: boolean;
  updateApiUrl: (url: string) => void;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: { name: string; email: string; phone?: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  syncDemoFlag: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [apiUrl, setApiUrlState] = useState(getApiBaseUrl());
  const [offlineDemo, setOfflineDemo] = useState(isOfflineDemoMode());

  const syncDemoFlag = useCallback(() => {
    setOfflineDemo(isOfflineDemoMode());
  }, []);

  const updateApiUrl = useCallback((url: string) => {
    setApiBaseUrl(url);
    setApiUrlState(getApiBaseUrl());
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await parkingoApi.login(email, password);
    setUser(res.user);
    setOfflineDemo(isOfflineDemoMode());
    return res.user;
  }, []);

  const register = useCallback(async (payload: { name: string; email: string; phone?: string; password: string }) => {
    const res = await parkingoApi.register(payload);
    setUser(res.user);
    setOfflineDemo(isOfflineDemoMode());
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await parkingoApi.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        apiUrl,
        offlineDemo,
        updateApiUrl,
        login,
        register,
        logout,
        syncDemoFlag,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
