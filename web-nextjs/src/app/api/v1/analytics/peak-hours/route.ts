import { getPeakHours, jsonOk, jsonOptions } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const lotParam = searchParams.get('lot_id');
  const lotId = lotParam ? Number(lotParam) : null;
  return jsonOk(getPeakHours(lotId && !Number.isNaN(lotId) ? lotId : null), 200, undefined, req);
}
