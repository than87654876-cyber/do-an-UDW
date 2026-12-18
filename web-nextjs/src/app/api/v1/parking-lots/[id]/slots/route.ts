import {
  authenticateRequest,
  createSlot,
  hasAnyRole,
  jsonError,
  jsonOk,
  jsonOptions,
  listSlotsByLot,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return jsonOk(listSlotsByLot(Number(id)), 200, undefined, req);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner'])) {
    return jsonError('Không có quyền thêm ô đỗ.', 403, req);
  }

  const body = (await req.json().catch(() => ({}))) as {
    zone_id?: number;
    slot_code?: string;
    vehicle_type?: 'motorbike' | 'car';
  };

  const slotCode = (body.slot_code || '').trim();
  if (!slotCode || !body.zone_id) {
    return jsonError('Vui lòng chọn khu vực hợp lệ và nhập mã ô đỗ.', 422, req);
  }

  const created = createSlot(user, Number(id), {
    zone_id: Number(body.zone_id),
    slot_code: slotCode,
    vehicle_type: body.vehicle_type === 'motorbike' ? 'motorbike' : 'car',
  });
  if (!created) return jsonError('Khu vực hoặc bãi xe không tồn tại.', 422, req);
  return jsonOk(created, 201, undefined, req);
}
