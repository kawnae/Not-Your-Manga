/**
 * Pure authorization helpers (unit-testable without Supabase I/O).
 */

export type AmrEntry =
  | string
  | {
      method?: unknown;
      timestamp?: unknown;
    };

/**
 * Maximum age for a password-recovery session to update a password.
 * Recovery AMR must prove a recent recovery event — refreshed sessions alone fail.
 */
export const RECOVERY_SESSION_MAX_AGE_SECONDS = 15 * 60;

/** Maximum age for "recent authentication" before factor removal / sensitive security changes. */
export const RECENT_AUTH_MAX_AGE_SECONDS = 10 * 60;

/** Methods that count as interactive authentication (not token refresh). */
export const INTERACTIVE_AMR_METHODS = new Set([
  "password",
  "otp",
  "totp",
  "oauth",
  "magiclink",
  "recovery",
  "invite",
  "sso/saml",
  "email/signup",
  "email_change",
  "mfa/totp",
  "mfa/phone",
  "webauthn",
]);

const RECOVERY_AMR_METHODS = new Set(["recovery"]);

export function parseAmrTimestampSeconds(
  entry: AmrEntry,
  nowSeconds: number,
): number | null {
  if (typeof entry === "string") {
    // String AMR has no timestamp — cannot prove recency.
    return null;
  }

  if (!entry || typeof entry !== "object") return null;

  const method =
    typeof entry.method === "string" ? entry.method.toLowerCase() : "";
  if (!method || method === "token_refresh" || method === "anonymous") {
    return null;
  }
  if (!INTERACTIVE_AMR_METHODS.has(method) && method !== "password") {
    // Unknown method with a timestamp — still accept if timestamp is valid,
    // except explicit non-interactive methods already filtered above.
  }

  const raw = entry.timestamp;
  const seconds =
    typeof raw === "number"
      ? raw
      : typeof raw === "string" && raw.trim() !== ""
        ? Number(raw)
        : NaN;

  if (!Number.isFinite(seconds)) return null;
  if (seconds <= 0) return null;
  // Reject far-future timestamps (clock skew allowance: 60s).
  if (seconds > nowSeconds + 60) return null;

  return Math.floor(seconds);
}

/**
 * Latest interactive authentication time from AMR claims.
 * Token refresh entries never count.
 */
export function latestInteractiveAuthAt(
  amr: unknown,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): number | null {
  if (!Array.isArray(amr) || amr.length === 0) return null;

  let latest: number | null = null;
  for (const entry of amr as AmrEntry[]) {
    if (
      typeof entry === "object" &&
      entry &&
      typeof entry.method === "string"
    ) {
      if (entry.method.toLowerCase() === "token_refresh") continue;
    }
    const ts = parseAmrTimestampSeconds(entry, nowSeconds);
    if (ts == null) continue;
    if (latest == null || ts > latest) latest = ts;
  }
  return latest;
}

export function isAuthenticationRecent(input: {
  amr: unknown;
  maximumAgeSeconds: number;
  nowSeconds?: number;
}): boolean {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (
    !Number.isFinite(input.maximumAgeSeconds) ||
    input.maximumAgeSeconds <= 0
  ) {
    return false;
  }
  const latest = latestInteractiveAuthAt(input.amr, now);
  if (latest == null) return false;
  return now - latest <= input.maximumAgeSeconds;
}

export function meetsRequiredAal(
  claimAal: unknown,
  requiredAal: "aal1" | "aal2",
): boolean {
  const aal = typeof claimAal === "string" ? claimAal.toLowerCase() : "";
  if (requiredAal === "aal1") {
    return aal === "aal1" || aal === "aal2";
  }
  return aal === "aal2";
}

/**
 * Latest recovery authentication timestamp from AMR claims.
 * String-only AMR entries and token_refresh never prove recovery.
 * Fail closed when AMR is missing or malformed.
 */
export function latestRecoveryAuthAt(
  amr: unknown,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): number | null {
  if (!Array.isArray(amr) || amr.length === 0) return null;

  let latest: number | null = null;
  for (const entry of amr as AmrEntry[]) {
    if (!entry || typeof entry !== "object") continue;
    const method =
      typeof entry.method === "string" ? entry.method.toLowerCase() : "";
    if (!RECOVERY_AMR_METHODS.has(method)) continue;
    const ts = parseAmrTimestampSeconds(entry, nowSeconds);
    if (ts == null) continue;
    if (latest == null || ts > latest) latest = ts;
  }
  return latest;
}

/**
 * True only when AMR proves a recent password-recovery authentication method.
 * Does not rely on JWT iat or a query parameter saying "recovery".
 */
export function isRecoveryAuthenticationRecent(input: {
  amr: unknown;
  maximumAgeSeconds?: number;
  nowSeconds?: number;
}): boolean {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAge = input.maximumAgeSeconds ?? RECOVERY_SESSION_MAX_AGE_SECONDS;
  if (!Number.isFinite(maxAge) || maxAge <= 0) return false;
  const latest = latestRecoveryAuthAt(input.amr, now);
  if (latest == null) return false;
  return now - latest <= maxAge;
}

export type PostAuthMfaDecision =
  { action: "continue" } | { action: "challenge" } | { action: "enroll" };

/**
 * Decide whether MFA challenge or enrollment is required after password/OAuth sign-in.
 * Administrators must enroll when no verified factor exists.
 * Non-admins only challenge when a verified factor already exists (optional MFA).
 */
export function decidePostAuthMfa(input: {
  isAdmin: boolean;
  currentLevel: unknown;
  nextLevel: unknown;
  verifiedFactorCount: number;
}): PostAuthMfaDecision {
  const current =
    typeof input.currentLevel === "string"
      ? input.currentLevel.toLowerCase()
      : "";
  const next =
    typeof input.nextLevel === "string" ? input.nextLevel.toLowerCase() : "";

  if (current === "aal2") {
    return { action: "continue" };
  }

  if (input.isAdmin && input.verifiedFactorCount === 0) {
    return { action: "enroll" };
  }

  if (
    (current === "aal1" || current === "") &&
    next === "aal2" &&
    input.verifiedFactorCount > 0
  ) {
    return { action: "challenge" };
  }

  if (input.isAdmin && input.verifiedFactorCount > 0 && current !== "aal2") {
    return { action: "challenge" };
  }

  return { action: "continue" };
}

export type AdminAalGate =
  | { status: "ok" }
  | { status: "enroll" }
  | { status: "challenge" }
  | { status: "forbidden" };

/**
 * Administrator AAL2 gate after trusted role membership is confirmed.
 * Browser-supplied AAL/role values must never be passed here.
 */
export function decideAdminAalGate(input: {
  isAdmin: boolean;
  currentLevel: unknown;
  verifiedFactorCount: number;
}): AdminAalGate {
  if (!input.isAdmin) return { status: "forbidden" };
  if (meetsRequiredAal(input.currentLevel, "aal2")) return { status: "ok" };
  if (input.verifiedFactorCount === 0) return { status: "enroll" };
  return { status: "challenge" };
}

/** Browser-supplied role/userId must never affect authorization. */
export function ignoreBrowserAuthzHints(_hints: {
  role?: unknown;
  userId?: unknown;
  user_metadata?: unknown;
  aal?: unknown;
}): null {
  return null;
}

export function metadataClaimsAdmin(userMetadata: unknown): boolean {
  if (!userMetadata || typeof userMetadata !== "object") return false;
  const role = (userMetadata as Record<string, unknown>).role;
  return role === "admin";
}
