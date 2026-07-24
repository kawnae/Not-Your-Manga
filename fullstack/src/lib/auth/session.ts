/**
 * Session helpers shared by auth server functions (pure / easy to test).
 */

export class AuthUnauthorizedError extends Error {
  readonly code = "UNAUTHORIZED" as const;

  constructor(message = "You must be signed in to continue.") {
    super(message);
    this.name = "AuthUnauthorizedError";
  }
}

/** getUser() / getClaims() style result — never trust getSession().user alone. */
export function verifiedUserFromGetUserResult<TUser>(input: {
  user: TUser | null | undefined;
  error: { message?: string } | null | undefined;
}): TUser | null {
  if (input.error || !input.user) return null;
  return input.user;
}

/** Already-expired / missing sessions should not fail logout. */
export function isBenignSignOutError(error: {
  message?: string;
  code?: string;
  status?: number;
}): boolean {
  const message = (error.message ?? "").toLowerCase();
  const code = (error.code ?? "").toLowerCase();

  return (
    code.includes("session_not_found") ||
    code.includes("session_expired") ||
    message.includes("auth session missing") ||
    message.includes("session from session_id claim in jwt does not exist") ||
    message.includes("not authenticated") ||
    error.status === 403
  );
}
