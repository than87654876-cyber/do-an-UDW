import { getLotById, jsonError, jsonOk, jsonOptions } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const lot = getLotById(Number(id));
  if (!lot) {
    return jsonError('Không tìm thấy bãi giữ xe.', 404, req);
  }
  return jsonOk(lot, 200, undefined, req);
}
