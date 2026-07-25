/**
 * Pure MFA helpers (unit-testable without Supabase I/O).
 */

export function normalizeFriendlyName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 64);
}

/**
 * Build a unique non-secret TOTP friendly name.
 * Never reuses an existing name (case-insensitive).
 */
export function resolveTotpFriendlyName(input: {
  requested?: string | null;
  existingNames: readonly (string | null | undefined)[];
}): string {
  const existing = new Set(
    input.existingNames
      .map((name) =>
        typeof name === "string" ? name.trim().toLowerCase() : "",
      )
      .filter(Boolean),
  );

  const requested = normalizeFriendlyName(input.requested);
  if (requested && !existing.has(requested.toLowerCase())) {
    return requested;
  }

  if (requested && existing.has(requested.toLowerCase())) {
    let suffix = 2;
    let candidate = `${requested} ${suffix}`;
    while (existing.has(candidate.toLowerCase())) {
      suffix += 1;
      candidate = `${requested} ${suffix}`;
    }
    return candidate.slice(0, 64);
  }

  let index = 1;
  let candidate = `Authenticator ${index}`;
  while (existing.has(candidate.toLowerCase())) {
    index += 1;
    candidate = `Authenticator ${index}`;
  }
  return candidate;
}

/**
 * Admin may remove a verified factor only when at least one other verified
 * factor would remain. Browser-supplied counts must never be trusted — pass
 * the server-fetched list.
 */
export function canAdminRemoveVerifiedFactor(input: {
  isAdmin: boolean;
  factorId: string;
  verifiedFactors: readonly { id: string }[];
}):
  { allowed: true } | { allowed: false; reason: "final_factor" | "not_found" } {
  const target = input.verifiedFactors.find(
    (factor) => factor.id === input.factorId,
  );
  if (!target) {
    return { allowed: false, reason: "not_found" };
  }
  if (!input.isAdmin) {
    return { allowed: true };
  }
  if (input.verifiedFactors.length <= 1) {
    return { allowed: false, reason: "final_factor" };
  }
  return { allowed: true };
}
