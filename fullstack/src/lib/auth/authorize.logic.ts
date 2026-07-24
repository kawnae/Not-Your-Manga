/**
 * Pure authorization helpers (unit-testable without Supabase I/O).
 */

export type AmrEntry =
  | string
  | {
      method?: unknown;
      timestamp?: unknown;
    };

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

/** Browser-supplied role/userId must never affect authorization. */
export function ignoreBrowserAuthzHints(_hints: {
  role?: unknown;
  userId?: unknown;
  user_metadata?: unknown;
}): null {
  return null;
}

export function metadataClaimsAdmin(userMetadata: unknown): boolean {
  if (!userMetadata || typeof userMetadata !== "object") return false;
  const role = (userMetadata as Record<string, unknown>).role;
  return role === "admin";
}
