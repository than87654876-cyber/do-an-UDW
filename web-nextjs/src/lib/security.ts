import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const RATE_WINDOW_MS = 5 * 60_000;
const MAX_ATTEMPTS = 10;

const globalBuckets = globalThis as unknown as {
  __parkingoLoginBuckets?: Map<string, RateBucket>;
};

function getBuckets(): Map<string, RateBucket> {
  if (!globalBuckets.__parkingoLoginBuckets) {
    globalBuckets.__parkingoLoginBuckets = new Map();
  }
  return globalBuckets.__parkingoLoginBuckets;
}

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const buckets = getBuckets();
  const entry = buckets.get(key);
  const now = Date.now();
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string): void {
  const buckets = getBuckets();
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearLoginFailures(key: string): void {
  getBuckets().delete(key);
}

export function resetAllRateLimits(): void {
  getBuckets().clear();
}

export function getAllowedOrigin(req?: Request): string {
  const configured = process.env.ALLOWED_ORIGIN?.trim();
  if (configured) return configured;
  const origin = req?.headers.get('origin');
  if (origin && /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+)(:\d+)?$/i.test(origin)) {
    return origin;
  }
  return '*';
}
