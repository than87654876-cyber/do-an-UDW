import { checkLoginRateLimit, clearLoginFailures, recordLoginFailure } from '@/lib/security';
import {
  attachSessionCookie,
  issueSessionToken,
  jsonError,
  jsonOk,
  jsonOptions,
  verifyCredentials,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string };
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rateKey = `${ip}:${email}`;

  const limit = checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    return jsonError(`Bạn đã thử quá nhiều lần. Vui lòng thử lại sau ${limit.retryAfterSec} giây.`, 429, req);
  }

  const result = verifyCredentials(email, password);
  if ('error' in result) {
    recordLoginFailure(rateKey);
    return jsonError(result.error, result.status, req);
  }

  clearLoginFailures(rateKey);
  const token = issueSessionToken(result.user.id);
  const res = jsonOk({ token, user: result.user }, 200, undefined, req);
  return attachSessionCookie(res, token);
}
