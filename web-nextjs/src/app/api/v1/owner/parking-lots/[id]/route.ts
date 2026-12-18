import { authenticateRequest, jsonError, jsonOk, jsonOptions, updateParkingLot } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const user = authenticateRequest(req);
  if (!user) return jsonError('Chưa đăng nhập.', 401, req);

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    address?: string;
    contact_phone?: string | null;
    open_time?: string;
    close_time?: string;
    latitude?: number;
    longitude?: number;
  };

  const result = updateParkingLot(user, Number(id), body);
  if ('error' in result) return jsonError(result.error, result.httpStatus, req);
  return jsonOk(result.lot, 200, undefined, req);
}
