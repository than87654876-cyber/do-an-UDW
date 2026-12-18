import {
  authenticateRequest,
  hasAnyRole,
  jsonError,
  jsonOk,
  jsonOptions,
  sweepDeviceHeartbeats,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function POST(req: Request) {
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner', 'staff'])) {
    return jsonError('Không có quyền quét heartbeat.', 403, req);
  }
  return jsonOk(sweepDeviceHeartbeats(), 200, undefined, req);
}
