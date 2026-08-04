/**
 * Shared client/server field rules for auth + onboarding forms.
 * Prefer these helpers for live UI messages; Zod schemas remain the server boundary.
 */

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_CHARSET_RE = /^[a-zA-Z0-9_]+$/;
const PASSWORD_HAS_DIGIT_RE = /\d/;
const PASSWORD_HAS_SPECIAL_RE = /[^A-Za-z0-9]/;

export const EMAIL_FORMAT_ERROR = "Please enter a valid email";
export const EMAIL_REGISTERED_ERROR = "This email is already registered";
export const PASSWORD_LENGTH_ERROR = "Must be 8-16 characters long";
export const PASSWORD_COMPLEXITY_ERROR =
  "Must contain a number and a special character";
export const PASSWORD_MISMATCH_ERROR = "Passwords do not match";
export const USERNAME_LENGTH_ERROR = "Must be 3-24 characters long";
export const USERNAME_CHARSET_ERROR =
  "Must only contain letters, numbers, and _";
export const SIGN_IN_CREDENTIALS_ERROR =
  "Invalid email, username or password. Try again.";

/** App-side auth attempt throttle (sign-in / sign-up / email check). */
export const APP_AUTH_ATTEMPT_LIMIT_ERROR =
  "Too many attempts. Please wait a moment and try again.";

/** Hosted Auth request/signup throttle surfaced from the provider. */
export const AUTH_SERVICE_ATTEMPT_LIMIT_ERROR =
  "The authentication service is limiting sign-ups. Wait a few minutes and try again.";

/** Hosted Auth confirmation-email send throttle. */
export const CONFIRMATION_EMAIL_LIMIT_ERROR =
  "Database is limiting confirmation emails. Wait a few minute and try again.";

export function isAuthAttemptLimitError(message: string): boolean {
  return (
    message === APP_AUTH_ATTEMPT_LIMIT_ERROR ||
    message === AUTH_SERVICE_ATTEMPT_LIMIT_ERROR ||
    message === CONFIRMATION_EMAIL_LIMIT_ERROR
  );
}

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 16;
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;

/** True when the identifier should be treated as an email for format checks. */
export function identifierLooksLikeEmail(identifier: string): boolean {
  return identifier.trim().includes("@");
}

export function isEmailFormatValid(email: string): boolean {
  const value = email.trim();
  if (!value || value.length > 320) return false;
  return EMAIL_FORMAT_RE.test(value);
}

/** Format error for a non-empty email; null when empty or valid. */
export function getEmailFormatError(email: string): string | null {
  if (!email.trim()) return null;
  return isEmailFormatValid(email) ? null : EMAIL_FORMAT_ERROR;
}

/**
 * Sign-in identifier: format-check only when it looks like an email.
 * Usernames are left unchecked.
 */
export function getSignInIdentifierError(identifier: string): string | null {
  if (!identifierLooksLikeEmail(identifier)) return null;
  return getEmailFormatError(identifier);
}

/**
 * Password errors — length first, then digit + special (never both at once).
 */
export function getPasswordError(password: string): string | null {
  if (!password) return null;
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH
  ) {
    return PASSWORD_LENGTH_ERROR;
  }
  if (
    !PASSWORD_HAS_DIGIT_RE.test(password) ||
    !PASSWORD_HAS_SPECIAL_RE.test(password)
  ) {
    return PASSWORD_COMPLEXITY_ERROR;
  }
  return null;
}

export function isPasswordValid(password: string): boolean {
  return password.length > 0 && getPasswordError(password) === null;
}

export function getConfirmPasswordError(
  password: string,
  confirmPassword: string,
): string | null {
  if (!confirmPassword) return null;
  return password === confirmPassword ? null : PASSWORD_MISMATCH_ERROR;
}

/**
 * Username format errors — length first, then charset (never both at once).
 * Leading/trailing `_` and reserved names stay server/availability concerns.
 */
export function getUsernameFormatError(username: string): string | null {
  const value = username.trim();
  if (!value) return null;
  if (
    value.length < USERNAME_MIN_LENGTH ||
    value.length > USERNAME_MAX_LENGTH
  ) {
    return USERNAME_LENGTH_ERROR;
  }
  if (!USERNAME_CHARSET_RE.test(value)) {
    return USERNAME_CHARSET_ERROR;
  }
  return null;
}

export function isUsernameFormatValid(username: string): boolean {
  return (
    username.trim().length > 0 && getUsernameFormatError(username) === null
  );
}
