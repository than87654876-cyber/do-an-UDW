import {
  attachSessionCookie,
  issueSessionToken,
  jsonError,
  jsonOk,
  jsonOptions,
  registerAccount,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const OPTIONS = jsonOptions;

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    phone?: string;
    password?: string;
  };
  const name = (body.name || '').trim();
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if (!name || !email || password.length < 6) {
    return jsonError('Vui lòng nhập đầy đủ tên, email và mật khẩu (>= 6 ký tự).', 422, req);
  }

  const result = registerAccount({ name, email, phone: body.phone, password });
  if ('error' in result) {
    return jsonError(result.error, result.status, req);
  }

  const token = issueSessionToken(result.user.id);
  const res = jsonOk({ token, user: result.user }, 201, undefined, req);
  return attachSessionCookie(res, token);
}
