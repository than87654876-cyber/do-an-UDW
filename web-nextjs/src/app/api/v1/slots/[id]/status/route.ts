import {
  authenticateRequest,
  hasAnyRole,
  jsonError,
  jsonOk,
  jsonOptions,
  updateSlotStatus,
  validSlotStatus,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner', 'staff'])) {
    return jsonError('Không có quyền cập nhật trạng thái ô đỗ.', 403, req);
  }

  const body = (await req.json().catch(() => ({}))) as {
    status?: string;
    manual_override?: boolean;
  };
  if (!validSlotStatus(body.status)) {
    return jsonError('Trạng thái ô đỗ không hợp lệ.', 422, req);
  }

  const updated = updateSlotStatus(user, Number(id), body.status, Boolean(body.manual_override));
  if (!updated) return jsonError('Không tìm thấy ô đỗ.', 404, req);
  return jsonOk(updated, 200, undefined, req);
}
