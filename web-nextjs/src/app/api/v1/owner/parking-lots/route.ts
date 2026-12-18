import {
  authenticateRequest,
  createParkingLot,
  hasAnyRole,
  jsonError,
  jsonOk,
  jsonOptions,
  listOwnerLots,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner', 'staff'])) {
    return jsonError('Không có quyền truy cập.', 403, req);
  }
  return jsonOk(listOwnerLots(user), 200, undefined, req);
}

export async function POST(req: Request) {
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);
  if (!hasAnyRole(user, ['admin', 'owner'])) {
    return jsonError('Chỉ Chủ bãi hoặc Admin mới có thể đăng ký bãi xe.', 403, req);
  }

  const body = (await req.json().catch(() => ({}))) as {
    code?: string;
    name?: string;
    address?: string;
    contact_phone?: string;
    latitude?: number;
    longitude?: number;
    open_time?: string;
    close_time?: string;
    motorbike_capacity?: number;
    car_capacity?: number;
  };

  const code = (body.code || '').trim();
  const name = (body.name || '').trim();
  const address = (body.address || '').trim();
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);

  if (!code || !name || !address || Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return jsonError('Thiếu thông tin bắt buộc (mã bãi, tên, địa chỉ, tọa độ).', 422, req);
  }

  const result = createParkingLot(user, {
    code,
    name,
    address,
    contact_phone: body.contact_phone,
    latitude,
    longitude,
    open_time: body.open_time,
    close_time: body.close_time,
    motorbike_capacity: body.motorbike_capacity,
    car_capacity: body.car_capacity,
  });

  if ('error' in result) {
    return jsonError(result.error, result.httpStatus, req);
  }

  return jsonOk(
    result.lot,
    201,
    {
      message:
        result.status === 'pending'
          ? 'Đã gửi đăng ký bãi xe. Đang chờ Admin xác minh & duyệt.'
          : 'Đã tạo bãi xe và kích hoạt thành công.',
    },
    req
  );
}
