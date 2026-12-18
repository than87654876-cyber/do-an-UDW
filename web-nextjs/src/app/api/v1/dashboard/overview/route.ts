import { authenticateRequest, buildOverview, hasAnyRole, jsonError, jsonOk, jsonOptions } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner', 'staff'])) {
    return jsonError('Bạn không có quyền truy cập bảng điều khiển.', 403, req);
  }
  return jsonOk(buildOverview(), 200, undefined, req);
}
