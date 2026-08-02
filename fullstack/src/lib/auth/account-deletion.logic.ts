/**
 * Pure helpers for self-serve account deletion decisions.
 */

export const ADMIN_ACCOUNT_DELETION_BLOCKED_ERROR =
  "Administrator accounts cannot be deleted this way.";

export function canSelfDeleteAccount(input: { isAdmin: boolean }): {
  allowed: boolean;
  reason?: "admin";
} {
  if (input.isAdmin) {
    return { allowed: false, reason: "admin" };
  }
  return { allowed: true };
}

export function requiredAalForAccountDeletion(input: {
  hasVerifiedMfa: boolean;
}): "aal1" | "aal2" {
  return input.hasVerifiedMfa ? "aal2" : "aal1";
}
