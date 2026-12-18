import {
  authenticateRequest,
  hasAnyRole,
  jsonError,
  jsonOk,
  jsonOptions,
  simulateDeviceOffline,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner', 'staff'])) {
    return jsonError('Không có quyền thao tác thiết bị.', 403, req);
  }

  const updated = simulateDeviceOffline(user, Number(id));
  if (!updated) return jsonError('Không tìm thấy thiết bị.', 404, req);
  return jsonOk(updated, 200, undefined, req);
}
