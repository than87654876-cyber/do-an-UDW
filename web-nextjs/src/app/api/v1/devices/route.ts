import { authenticateRequest, hasAnyRole, jsonError, jsonOk, jsonOptions, listDevices } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner', 'staff'])) {
    return jsonError('Không có quyền truy cập thiết bị IoT.', 403, req);
  }
  return jsonOk(listDevices(), 200, undefined, req);
}
