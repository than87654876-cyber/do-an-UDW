'use client';

import { StatusBadge } from '@/components/StatusBadge';
import { useI18n } from '@/context/i18n-context';
import { apiRequest } from '@/lib/api';
import type { AuditLog, LotReport, ParkingLot, ReportStatus, RoleName, User } from '@/types/parking';

interface AdminPanelProps {
  lots: ParkingLot[];
  users: User[];
  auditLogs: AuditLog[];
  reports: LotReport[];
  onRefresh: () => Promise<void>;
  onMessage: (msg: string, isError?: boolean) => void;
}

const ALL_ROLES: RoleName[] = ['admin', 'owner', 'staff'];

export function AdminPanel({ lots, users, auditLogs, reports, onRefresh, onMessage }: AdminPanelProps) {
  const { lang, t } = useI18n();
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US';

  async function toggleRole(user: User, role: RoleName) {
    const has = user.roles.includes(role);
    const next = has ? user.roles.filter((r) => r !== role) : [...user.roles, role];
    if (next.length === 0) return;
    try {
      await apiRequest(`/admin/users/${user.id}/roles`, {
        method: 'PATCH',
        body: JSON.stringify({ roles: next }),
      });
      onMessage(`Updated ${user.email}`);
      await onRefresh();
    } catch (e) {
      onMessage((e as Error).message, true);
    }
  }

  async function handleLotDecision(lot: ParkingLot, action: 'approve' | 'reject' | 'suspend') {
    try {
      await apiRequest(`/admin/parking-lots/${lot.id}/${action}`, { method: 'POST' });
      onMessage(`${lot.code} → ${action}`);
      await onRefresh();
    } catch (e) {
      onMessage((e as Error).message, true);
    }
  }

  async function handleReportDecision(report: LotReport, status: ReportStatus) {
    try {
      await apiRequest(`/admin/reports/${report.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      onMessage(`Report #${report.id} → ${status}`);
      await onRefresh();
    } catch (e) {
      onMessage((e as Error).message, true);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <h3 style={{ marginTop: 0 }}>
          {lang === 'vi' ? 'Phản ánh & Đóng góp từ cộng đồng tài xế' : 'Driver Community Reports'} ({reports.length})
        </h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('lotNameLabel')}</th>
                <th>{lang === 'vi' ? 'Loại tin' : 'Type'}</th>
                <th>{lang === 'vi' ? 'Nội dung' : 'Note'}</th>
                <th>{t('status')}</th>
                <th>{t('action')}</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((rep) => (
                <tr key={rep.id}>
                  <td>
                    <strong>{rep.lot_name}</strong>
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {rep.reporter_name} · {new Date(rep.created_at).toLocaleString(locale)}
                    </div>
                  </td>
                  <td><span className="badge badge-pending">{rep.report_type}</span></td>
                  <td style={{ fontSize: 12.5 }}>{rep.note || '-'}</td>
                  <td>
                    <span className={`badge ${rep.status === 'resolved' ? 'badge-approved' : rep.status === 'dismissed' ? 'badge-suspended' : 'badge-pending'}`}>
                      {rep.status}
                    </span>
                  </td>
                  <td>
                    {rep.status === 'open' && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="btn btn-primary" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => void handleReportDecision(rep, 'resolved')}>
                          {lang === 'vi' ? 'Đã xử lý' : 'Resolve'}
                        </button>
                        <button type="button" className="btn" style={{ padding: '4px 9px', fontSize: 12 }} onClick={() => void handleReportDecision(rep, 'dismissed')}>
                          {lang === 'vi' ? 'Bỏ qua' : 'Dismiss'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{t('lotApprovalTitle')}</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('lotCodeLabel')}</th>
                <th>{t('lotNameLabel')}</th>
                <th>{t('addressLabel')}</th>
                <th>{t('status')}</th>
                <th>{t('action')}</th>
              </tr>
            </thead>
            <tbody>
              {lots.map((lot) => (
                <tr key={lot.id}>
                  <td><strong>{lot.code}</strong></td>
                  <td>
                    <div><strong>{lot.name}</strong></div>
                    <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>
                      {lot.owner?.email || `Owner #${lot.owner_id}`} · {lot.total_slots ?? 0} {t('spotsLeft')}
                    </div>
                  </td>
                  <td style={{ fontSize: 12.5 }}>{lot.address}</td>
                  <td><StatusBadge status={lot.status || 'approved'} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {lot.status !== 'approved' && (
                        <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => void handleLotDecision(lot, 'approve')}>
                          {t('approveBtn')}
                        </button>
                      )}
                      {lot.status === 'pending' && (
                        <button type="button" className="btn btn-danger" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => void handleLotDecision(lot, 'reject')}>
                          {t('rejectBtn')}
                        </button>
                      )}
                      {lot.status === 'approved' && (
                        <button type="button" className="btn btn-warning" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => void handleLotDecision(lot, 'suspend')}>
                          {t('suspendBtn')}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{t('rbacTitle')}</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>{t('emailLabel')}</th>
                <th>Roles</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.name}</strong></td>
                  <td>{u.email}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {ALL_ROLES.map((role) => {
                        const active = u.roles.includes(role);
                        return (
                          <button
                            key={role}
                            type="button"
                            className={`btn ${active ? 'btn-primary' : ''}`}
                            style={{ padding: '4px 10px', fontSize: 12 }}
                            onClick={() => void toggleRole(u, role)}
                          >
                            {role}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginTop: 0 }}>{t('auditTitle')}</h3>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>Time</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.slice(0, 15).map((a) => (
                <tr key={a.id}>
                  <td>{a.actor?.email || a.actor_id || 'System'}</td>
                  <td><strong>{a.action}</strong></td>
                  <td>{a.entity_type} #{a.entity_id}</td>
                  <td>{new Date(a.created_at).toLocaleString(locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
