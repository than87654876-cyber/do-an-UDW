'use client';

import { useCallback, useEffect, useState } from 'react';
import { Building2, Cpu, LayoutDashboard, LayoutGrid, LogOut, RefreshCw, Settings } from 'lucide-react';
import { AdminPanel } from '@/components/portal/AdminPanel';
import { IotPanel } from '@/components/portal/IotPanel';
import { LotsPanel } from '@/components/portal/LotsPanel';
import { OverviewPanel } from '@/components/portal/OverviewPanel';
import { SlotMapPanel } from '@/components/portal/SlotMapPanel';
import { useI18n } from '@/context/i18n-context';
import { apiRequest, setToken } from '@/lib/api';
import type {
  AuditLog,
  DashboardOverview,
  LotReport,
  ParkingDevice,
  ParkingLot,
  PeakHourPoint,
  SensorLog,
  User,
} from '@/types/parking';

type PortalTab = 'overview' | 'lots' | 'slotmap' | 'iot' | 'admin';

export default function PortalPage() {
  const { lang, t } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [tab, setTab] = useState<PortalTab>('overview');
  const [email, setEmail] = useState('admin@parkingo.vn');
  const [password, setPassword] = useState('Password123!');
  const [notice, setNotice] = useState<{ text: string; isError: boolean } | null>(null);

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [lots, setLots] = useState<ParkingLot[]>([]);
  const [devices, setDevices] = useState<ParkingDevice[]>([]);
  const [logs, setLogs] = useState<SensorLog[]>([]);
  const [peakHours, setPeakHours] = useState<PeakHourPoint[]>([]);
  const [reports, setReports] = useState<LotReport[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const showMessage = useCallback((text: string, isError = false) => {
    setNotice({ text, isError });
    setTimeout(() => setNotice(null), 5000);
  }, []);

  const loadData = useCallback(
    async (currentUser: User) => {
      try {
        const [ov, lotList, deviceList, peakList, reportList] = await Promise.all([
          apiRequest<DashboardOverview>('/dashboard/overview'),
          apiRequest<ParkingLot[]>('/owner/parking-lots'),
          apiRequest<ParkingDevice[]>('/devices'),
          apiRequest<PeakHourPoint[]>('/analytics/peak-hours'),
          apiRequest<LotReport[]>('/admin/reports').catch(() => []),
        ]);
        setOverview(ov);
        setLots(lotList);
        setDevices(deviceList);
        setPeakHours(peakList);
        setReports(reportList);
        setLastUpdated(new Date());

        if (deviceList[0]) {
          const firstLogs = await apiRequest<SensorLog[]>(`/devices/${deviceList[0].id}/logs`).catch(() => []);
          setLogs(firstLogs);
        }

        if (currentUser.roles.includes('admin')) {
          const [uList, aLogs] = await Promise.all([
            apiRequest<User[]>('/admin/users'),
            apiRequest<AuditLog[]>('/admin/audit-logs'),
          ]);
          setUsers(uList);
          setAuditLogs(aLogs);
        }
      } catch (e) {
        showMessage((e as Error).message, true);
      }
    },
    [showMessage]
  );

  useEffect(() => {
    apiRequest<User>('/auth/me')
      .then((u) => {
        setUser(u);
        return loadData(u);
      })
      .catch(() => setToken(null));
  }, [loadData]);

  useEffect(() => {
    if (!user) return;
    const timer = setInterval(() => {
      void loadData(user);
    }, 8000);
    return () => clearInterval(timer);
  }, [user, loadData]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setToken(res.token);
      setUser(res.user);
      await loadData(res.user);
    } catch (err) {
      showMessage((err as Error).message, true);
    }
  }

  function handleLogout() {
    void apiRequest('/auth/logout', { method: 'POST' }).catch(() => undefined);
    setToken(null);
    setUser(null);
  }

  if (!user) {
    return (
      <div className="login-shell">
        <form className="login-card" onSubmit={handleLogin}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <span className="brand-pin">P</span>
            <div>
              <h2 style={{ margin: 0, fontSize: 20 }}>{t('portalLoginTitle')}</h2>
              <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>{t('portalLoginSub')}</div>
            </div>
          </div>

          {notice && <div className={`alert ${notice.isError ? 'alert-error' : 'alert-ok'}`}>{notice.text}</div>}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
            <div>
              <div className="card-title">{t('emailLabel')}</div>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <div className="card-title">{t('passwordLabel')}</div>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary" style={{ padding: '11px 16px' }}>
              {t('login')}
            </button>
          </div>

          <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>{t('quickDemoTitle')}</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['admin@parkingo.vn', 'owner@parkingo.vn', 'staff@parkingo.vn'].map((demo) => (
                <button
                  key={demo}
                  type="button"
                  className="btn"
                  style={{ fontSize: 11.5, padding: '5px 10px' }}
                  onClick={() => {
                    setEmail(demo);
                    setPassword('Password123!');
                  }}
                >
                  {demo.split('@')[0]}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    );
  }

  const isAdmin = user.roles.includes('admin');
  const canManage = user.roles.some((r) => ['admin', 'owner', 'staff'].includes(r));

  const menuItems: Array<{ key: PortalTab; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: t('menuOverview'), icon: <LayoutDashboard size={16} /> },
    { key: 'lots', label: t('menuLots'), icon: <Building2 size={16} /> },
    { key: 'slotmap', label: t('menuSlotMap'), icon: <LayoutGrid size={16} /> },
    { key: 'iot', label: t('menuIot'), icon: <Cpu size={16} /> },
    ...(isAdmin ? [{ key: 'admin' as const, label: t('menuAdmin'), icon: <Settings size={16} /> }] : []),
  ];

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand-name">{user.name}</div>
        <div className="brand-sub">{user.roles.join(' · ')}</div>

        {menuItems.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`nav-btn ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}

        <div style={{ marginTop: 'auto', paddingTop: 18 }}>
          <button type="button" className="nav-btn" style={{ width: '100%' }} onClick={handleLogout}>
            <LogOut size={16} />
            <span>{t('logout')}</span>
          </button>
        </div>
      </aside>

      <main className="main">
        <div className="topbar">
          <div>
            <h2 style={{ margin: 0 }}>{menuItems.find((m) => m.key === tab)?.label}</h2>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {lastUpdated.toLocaleTimeString(lang === 'vi' ? 'vi-VN' : 'en-US')}
            </div>
          </div>

          <button type="button" className="btn" onClick={() => void loadData(user)}>
            <RefreshCw size={14} /> {t('refresh')}
          </button>
        </div>

        {notice && <div className={`alert ${notice.isError ? 'alert-error' : 'alert-ok'}`}>{notice.text}</div>}

        {tab === 'overview' && (
          <OverviewPanel overview={overview} lots={lots} devices={devices} peakHours={peakHours} />
        )}
        {tab === 'lots' && (
          <LotsPanel lots={lots} canManage={canManage} onRefresh={() => loadData(user)} onMessage={showMessage} />
        )}
        {tab === 'slotmap' && (
          <SlotMapPanel lots={lots} onRefresh={() => loadData(user)} onMessage={showMessage} />
        )}
        {tab === 'iot' && (
          <IotPanel devices={devices} logs={logs} onRefresh={() => loadData(user)} onMessage={showMessage} />
        )}
        {tab === 'admin' && isAdmin && (
          <AdminPanel
            lots={lots}
            users={users}
            auditLogs={auditLogs}
            reports={reports}
            onRefresh={() => loadData(user)}
            onMessage={showMessage}
          />
        )}
      </main>
    </div>
  );
}
