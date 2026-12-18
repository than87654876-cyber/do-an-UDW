import { authenticateRequest, jsonError, jsonOk, jsonOptions, listUsers } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!user.roles.includes('admin')) return jsonError('Chỉ Admin mới có quyền xem danh sách người dùng.', 403, req);
  return jsonOk(listUsers(), 200, undefined, req);
}
