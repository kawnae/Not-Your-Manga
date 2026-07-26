/**
 * Pure CSRF origin helpers — unit-testable without the request runtime.
 */

export function isTrustedOrigin(
  origin: string,
  trustedOrigins: readonly string[],
): boolean {
  if (!origin || origin === "null") return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    // Reject protocol-relative / malformed leftovers.
    if (!parsed.host) return false;
    return trustedOrigins.includes(parsed.origin);
  } catch {
    return false;
  }
}

export function matchCsrfOrigin(
  candidate: string,
  trustedOrigins: readonly string[],
): boolean {
  return isTrustedOrigin(candidate, trustedOrigins);
}
