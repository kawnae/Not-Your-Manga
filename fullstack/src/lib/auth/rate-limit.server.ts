import { getRequestIP, setResponseHeader } from "@tanstack/react-start/server";

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 20;

function prune(now: number) {
  if (buckets.size < 2_000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * In-memory rate limit for auth entry points (login, signup, recovery, MFA).
 *
 * IMPORTANT — not production-grade on Cloudflare Workers / multi-instance deploys:
 * this Map is process-local and resets on isolate recycle. Keep it as a secondary
 * defence only. Rely on Supabase Auth endpoint rate limits + Turnstile as primary
 * controls. Do not describe this as distributed rate limiting.
 */
export function assertAuthRateLimit(scope: string, subject: string): void {
  const now = Date.now();
  prune(now);

  let ip = "unknown";
  try {
    ip = getRequestIP({ xForwardedFor: true }) ?? "unknown";
  } catch {
    ip = "unknown";
  }

  const key = `${scope}:${ip}:${subject.toLowerCase()}`;
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }

  existing.count += 1;
  if (existing.count > MAX_ATTEMPTS) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000),
    );
    try {
      setResponseHeader("Retry-After", String(retryAfterSec));
    } catch {
      // Outside a request context (unit tests) — ignore.
    }
    throw new Error("RATE_LIMITED");
  }
}

export const GENERIC_LOGIN_ERROR = "Invalid username/email or password.";
export const GENERIC_SIGNUP_ERROR =
  "Could not create your account. Try a different username or email.";
export const RATE_LIMIT_ERROR =
  "Too many attempts. Please wait a moment and try again.";
