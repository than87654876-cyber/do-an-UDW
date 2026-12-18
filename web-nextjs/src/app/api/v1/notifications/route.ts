import { authenticateRequest, jsonError, jsonOk, jsonOptions, listNotifications } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function GET(req: Request) {
  const user = authenticateRequest(req);
  if (!user) return jsonError('Unauthorized', 401, req);
  return jsonOk(listNotifications(user.id), 200, undefined, req);
}
