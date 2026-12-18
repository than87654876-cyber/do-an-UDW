import { authenticateRequest, jsonError, jsonOk, jsonOptions, updateUserRoles } from '@/lib/server-store';
import type { RoleName } from '@/types/parking';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

const ALLOWED: RoleName[] = ['admin', 'owner', 'staff', 'customer'];

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const actor = authenticateRequest(req);
  if (!actor) return jsonError('Chưa đăng nhập.', 401, req);
  if (!actor.roles.includes('admin')) return jsonError('Chỉ Admin mới được phân quyền.', 403, req);

  const body = (await req.json().catch(() => ({}))) as { roles?: string[] };
  const roles = (body.roles || []).filter((r): r is RoleName => ALLOWED.includes(r as RoleName));
  if (roles.length === 0) return jsonError('Cần tối thiểu 1 vai trò hợp lệ.', 422, req);

  const updated = updateUserRoles(actor, Number(id), roles);
  if (!updated) return jsonError('Không tìm thấy tài khoản.', 404, req);
  return jsonOk(updated, 200, undefined, req);
}
