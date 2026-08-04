import { getRequestIP, setResponseHeader } from "@tanstack/react-start/server";

import { isDevelopmentRuntime } from "../security/security-config.server.ts";
import { APP_AUTH_ATTEMPT_LIMIT_ERROR } from "./field-rules.ts";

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
  // Local iteration should never lock out signup/signin while debugging.
  // TURNSTILE_USE_TEST_KEYS is an explicit local-dev signal in .env.local.
  if (isDevelopmentRuntime() || process.env.TURNSTILE_USE_TEST_KEYS === "1") {
    return;
  }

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

/** Clears all buckets — used after raising local limits / in tests. */
export function clearAuthRateLimits(): void {
  buckets.clear();
}

// Hot-reload / module re-eval in local dev clears any lockout immediately.
if (isDevelopmentRuntime()) {
  clearAuthRateLimits();
}

export const GENERIC_LOGIN_ERROR =
  "Invalid email, username or password. Try again.";
export const GENERIC_SIGNUP_ERROR =
  "Could not create your account. Try a different username or email.";
export const RATE_LIMIT_ERROR = APP_AUTH_ATTEMPT_LIMIT_ERROR;
