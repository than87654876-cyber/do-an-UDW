import { clearSessionCookie, jsonOk, jsonOptions, revokeSessionFromRequest } from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function POST(req: Request) {
  revokeSessionFromRequest(req);
  const res = jsonOk({ logged_out: true }, 200, undefined, req);
  return clearSessionCookie(res);
}
