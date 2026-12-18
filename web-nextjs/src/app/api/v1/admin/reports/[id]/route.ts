import {
  authenticateRequest,
  jsonError,
  jsonOk,
  jsonOptions,
  updateCommunityReportStatus,
} from '@/lib/server-store';
import type { ReportStatus } from '@/types/parking';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const actor = authenticateRequest(req);
  if (!actor) return jsonError('Chưa đăng nhập.', 401, req);
  if (!actor.roles.includes('admin')) return jsonError('Chỉ Admin mới có quyền xử lý phản ánh.', 403, req);

  const body = (await req.json().catch(() => ({}))) as { status?: string };
  if (body.status !== 'open' && body.status !== 'resolved' && body.status !== 'dismissed') {
    return jsonError('Trạng thái phản ánh không hợp lệ.', 422, req);
  }

  const updated = updateCommunityReportStatus(actor, Number(id), body.status as ReportStatus);
  if (!updated) return jsonError('Không tìm thấy phản ánh.', 404, req);
  return jsonOk(updated, 200, undefined, req);
}
