import { buildOverview, jsonOk, jsonOptions } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const ov = buildOverview();
  return jsonOk(
    {
      status: 'ok',
      runtime: 'next.js',
      database: 'sqlite-wal',
      lots_count: ov.total_lots,
      slots_count: ov.total_slots,
      open_reports: ov.open_reports,
      timestamp: new Date().toISOString(),
    },
    200,
    undefined,
    req
  );
}
