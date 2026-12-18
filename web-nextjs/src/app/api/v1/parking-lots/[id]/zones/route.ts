import { authenticateRequest, createZone, hasAnyRole, jsonError, jsonOk, jsonOptions } from '@/lib/server-store';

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
  if (!hasAnyRole(user, ['admin', 'owner'])) {
    return jsonError('Không có quyền thêm khu vực.', 403, req);
  }

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    floor?: string;
    vehicle_type?: 'motorbike' | 'car';
  };
  const name = (body.name || '').trim();
  if (!name) return jsonError('Vui lòng nhập tên khu vực.', 422, req);

  const created = createZone(user, Number(id), {
    name,
    floor: body.floor || 'Tầng trệt',
    vehicle_type: body.vehicle_type === 'motorbike' ? 'motorbike' : 'car',
  });
  if (!created) return jsonError('Không tìm thấy bãi xe.', 404, req);
  return jsonOk(created, 201, undefined, req);
}
