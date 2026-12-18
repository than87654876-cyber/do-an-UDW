import { createCommunityReport, jsonError, jsonOk, jsonOptions } from '@/lib/server-store';
import type { ReportType } from '@/types/parking';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

const VALID_TYPES: ReportType[] = ['closed', 'wrong_location', 'available_now', 'full_now', 'new_lot'];

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    lot_id?: number | null;
    lot_name?: string;
    report_type?: string;
    note?: string;
    reporter_name?: string;
    latitude?: number | null;
    longitude?: number | null;
  };

  const lotName = (body.lot_name || '').trim();
  if (!lotName || !VALID_TYPES.includes(body.report_type as ReportType)) {
    return jsonError('Vui lòng chọn loại phản ánh và tên bãi giữ xe.', 422, req);
  }

  const created = createCommunityReport({
    lot_id: body.lot_id ?? null,
    lot_name: lotName,
    report_type: body.report_type as ReportType,
    note: body.note,
    reporter_name: body.reporter_name,
    latitude: body.latitude ?? null,
    longitude: body.longitude ?? null,
  });

  return jsonOk(created, 201, { message: 'Cảm ơn đóng góp của bạn! Phản ánh đã gửi đến quản trị viên.' }, req);
}
