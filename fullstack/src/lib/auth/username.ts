/** Reserved route / system usernames (keep in sync with SQL is_reserved_username). */
export const RESERVED_USERNAMES = new Set([
  "about",
  "account",
  "admin",
  "administrator",
  "api",
  "auth",
  "callback",
  "cookies",
  "copyright",
  "delete",
  "help",
  "legal",
  "library",
  "login",
  "logout",
  "me",
  "mod",
  "moderator",
  "notyourmanga",
  "null",
  "onboarding",
  "owner",
  "privacy",
  "profile",
  "root",
  "settings",
  "sign-in",
  "sign-up",
  "signin",
  "signout",
  "signup",
  "staff",
  "support",
  "system",
  "terms",
  "undefined",
  "user",
  "username",
  "www",
]);

const USERNAME_RE = /^[a-z0-9_]+$/;

/** Trim + lowercase. Does not validate format. */
export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsernameFormat(username: string): boolean {
  if (username.length < 3 || username.length > 24) return false;
  if (!USERNAME_RE.test(username)) return false;
  if (username.startsWith("_") || username.endsWith("_")) return false;
  if (RESERVED_USERNAMES.has(username)) return false;
  return true;
}

export function parseUsername(raw: string): string | null {
  const normalized = normalizeUsername(raw);
  if (!isValidUsernameFormat(normalized)) return null;
  return normalized;
}

export function normalizeDisplayName(raw: string): string {
  return raw.trim();
}

export function isValidDisplayName(displayName: string): boolean {
  const length = [...displayName].length;
  return length >= 1 && length <= 50;
}

/** True when the identifier should be treated as an email for login. */
export function looksLikeEmail(identifier: string): boolean {
  const value = identifier.trim();
  if (!value.includes("@")) return false;
  // Conservative: must look like local@domain with a dot in domain
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
