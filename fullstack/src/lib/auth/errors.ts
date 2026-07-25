/**
 * Normalized authorization errors for server functions and route handlers.
 * Safe for client-facing messages — never include SQL, tokens, or stack traces.
 */

export type AuthErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "RECENT_AUTH_REQUIRED"
  | "AAL_REQUIRED"
  | "RECOVERY_SESSION_REQUIRED"
  | "AUTHZ_LOOKUP_FAILED";

export class AuthzError extends Error {
  readonly code: AuthErrorCode;
  readonly httpStatus: 401 | 403 | 500;

  constructor(
    code: AuthErrorCode,
    message: string,
    httpStatus: 401 | 403 | 500,
  ) {
    super(message);
    this.name = "AuthzError";
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

export function unauthenticatedError(
  message = "You must be signed in to continue.",
): AuthzError {
  return new AuthzError("UNAUTHENTICATED", message, 401);
}

export function forbiddenError(
  message = "You do not have permission to continue.",
): AuthzError {
  return new AuthzError("FORBIDDEN", message, 403);
}

export function recentAuthRequiredError(
  message = "Please sign in again to continue.",
): AuthzError {
  return new AuthzError("RECENT_AUTH_REQUIRED", message, 401);
}

export function aalRequiredError(
  message = "A higher authentication assurance level is required.",
): AuthzError {
  return new AuthzError("AAL_REQUIRED", message, 401);
}

export function recoverySessionRequiredError(
  message = "This password reset link is invalid or has expired. Request a new one.",
): AuthzError {
  return new AuthzError("RECOVERY_SESSION_REQUIRED", message, 401);
}

export function authzLookupFailedError(
  message = "Could not verify authorization. Please try again.",
): AuthzError {
  return new AuthzError("AUTHZ_LOOKUP_FAILED", message, 500);
}

/** Safe client/server-fn payload — no internal details. */
export function serializeAuthzError(error: unknown): {
  ok: false;
  error: string;
  code: AuthErrorCode | "UNKNOWN";
} {
  if (error instanceof AuthzError) {
    return { ok: false, error: error.message, code: error.code };
  }

  return {
    ok: false,
    error: "Something went wrong. Please try again.",
    code: "UNKNOWN",
  };
}

export function isAuthzError(error: unknown): error is AuthzError {
  return error instanceof AuthzError;
}
