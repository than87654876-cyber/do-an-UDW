'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '@/context/i18n-context';
import { apiRequest } from '@/lib/api';
import type { ReportType } from '@/types/parking';

interface ReportLotModalProps {
  lotId?: number | null;
  defaultLotName?: string;
  latitude?: number | null;
  longitude?: number | null;
  onClose: () => void;
}

export function ReportLotModal({
  lotId = null,
  defaultLotName = '',
  latitude = null,
  longitude = null,
  onClose,
}: ReportLotModalProps) {
  const { lang } = useI18n();
  const [reportType, setReportType] = useState<ReportType>(lotId ? 'available_now' : 'new_lot');
  const [lotName, setLotName] = useState(defaultLotName);
  const [reporterName, setReporterName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!lotName.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiRequest('/reports', {
        method: 'POST',
        body: JSON.stringify({
          lot_id: lotId,
          lot_name: lotName.trim(),
          report_type: reportType,
          note: note.trim(),
          reporter_name: reporterName.trim() || (lang === 'vi' ? 'Tài xế cộng đồng' : 'Community Driver'),
          latitude,
          longitude,
        }),
      });
      setFeedback({
        text:
          lang === 'vi'
            ? 'Đã gửi đóng góp thành công! Quản trị viên sẽ xem xét ngay.'
            : 'Report submitted! Admins will review it shortly.',
        isError: false,
      });
      setTimeout(onClose, 1200);
    } catch (err) {
      setFeedback({ text: (err as Error).message, isError: true });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: 'rgba(15, 23, 42, 0.52)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <form
        className="card"
        style={{ width: '100%', maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 12 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>
            {lang === 'vi' ? 'Đóng góp / Báo tình trạng bãi xe' : 'Report / Suggest Parking Lot'}
          </h3>
          <button type="button" className="btn" style={{ padding: '4px 8px' }} onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {feedback && (
          <div className={`alert ${feedback.isError ? 'alert-error' : 'alert-ok'}`} style={{ marginBottom: 0 }}>
            {feedback.text}
          </div>
        )}

        <div>
          <div className="card-title">{lang === 'vi' ? 'Loại phản ánh' : 'Report type'}</div>
          <select
            className="select"
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
          >
            <option value="available_now">
              {lang === 'vi' ? 'Báo nhanh: Hiện đang còn nhiều chỗ' : 'Live update: Spots available'}
            </option>
            <option value="full_now">
              {lang === 'vi' ? 'Báo nhanh: Hiện bãi đã đầy' : 'Live update: Lot is full'}
            </option>
            <option value="closed">
              {lang === 'vi' ? 'Bãi đã đóng cửa / ngừng nhận xe' : 'Lot is closed'}
            </option>
            <option value="wrong_location">
              {lang === 'vi' ? 'Sai vị trí hoặc sai địa chỉ' : 'Wrong location / address'}
            </option>
            <option value="new_lot">
              {lang === 'vi' ? 'Đề xuất thêm bãi giữ xe mới' : 'Suggest a new parking lot'}
            </option>
          </select>
        </div>

        <div>
          <div className="card-title">{lang === 'vi' ? 'Tên bãi / địa điểm' : 'Lot name / address'}</div>
          <input
            className="input"
            value={lotName}
            onChange={(e) => setLotName(e.target.value)}
            placeholder={lang === 'vi' ? 'VD: Bãi giữ xe Hẻm 45 Lê Lợi' : 'e.g. Le Loi Parking'}
            required
          />
        </div>

        <div>
          <div className="card-title">{lang === 'vi' ? 'Ghi chú thêm' : 'Additional note'}</div>
          <input
            className="input"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              lang === 'vi'
                ? 'VD: Mở đến 22h, nhận cả xe máy và ô tô...'
                : 'e.g. Open until 10pm, motorbikes and cars...'
            }
          />
        </div>

        <div>
          <div className="card-title">{lang === 'vi' ? 'Tên của bạn (tùy chọn)' : 'Your name (optional)'}</div>
          <input
            className="input"
            value={reporterName}
            onChange={(e) => setReporterName(e.target.value)}
            placeholder={lang === 'vi' ? 'Tài xế cộng đồng' : 'Community Driver'}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
          <button type="button" className="btn" onClick={onClose}>
            {lang === 'vi' ? 'Hủy' : 'Cancel'}
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? lang === 'vi'
                ? 'Đang gửi...'
                : 'Submitting...'
              : lang === 'vi'
                ? 'Gửi đóng góp'
                : 'Submit'}
          </button>
        </div>
      </form>
    </div>
  );
}
