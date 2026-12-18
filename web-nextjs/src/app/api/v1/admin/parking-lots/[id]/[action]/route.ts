import { authenticateRequest, decideParkingLot, jsonError, jsonOk, jsonOptions } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; action: string }> }
) {
  const { id, action } = await context.params;
  const actor = authenticateRequest(req);
  if (!actor) return jsonError('Chưa đăng nhập.', 401, req);
  if (!actor.roles.includes('admin')) return jsonError('Chỉ Admin mới có quyền duyệt bãi xe.', 403, req);

  if (action !== 'approve' && action !== 'reject' && action !== 'suspend') {
    return jsonError('Thao tác không hợp lệ.', 400, req);
  }

  const result = decideParkingLot(actor, Number(id), action);
  if ('error' in result) return jsonError(result.error, result.httpStatus, req);
  return jsonOk(result.lot, 200, undefined, req);
}
