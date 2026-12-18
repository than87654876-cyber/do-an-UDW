import { ingestDeviceTelemetry, jsonError, jsonOk, jsonOptions } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function POST(req: Request) {
  const token = (req.headers.get('x-device-token') || '').trim();
  const body = (await req.json().catch(() => ({}))) as {
    device_uid?: string;
    distance_cm?: number | null;
    is_occupied?: boolean;
    samples?: number;
    stable_count?: number;
    heartbeat?: boolean;
    rssi?: number | null;
    seq?: number | null;
    measured_at?: string;
  };

  const result = ingestDeviceTelemetry(token, body);
  if ('error' in result) return jsonError(result.error, result.httpStatus, req);
  return jsonOk(result, 200, undefined, req);
}
