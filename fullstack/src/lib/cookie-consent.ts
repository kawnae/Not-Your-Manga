/**
 * First-visit cookie consent preference (client localStorage only).
 * Auth cookies are strictly necessary and are never gated by this choice.
 */

export type CookieConsentDecision = "accepted" | "declined";

export const COOKIE_CONSENT_STORAGE_KEY = "notyourmanga-cookie-consent";

export function isCookieConsentDecision(
  value: unknown,
): value is CookieConsentDecision {
  return value === "accepted" || value === "declined";
}

export function readCookieConsent(): CookieConsentDecision | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    return isCookieConsentDecision(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function hasCookieConsentDecision(): boolean {
  return readCookieConsent() !== null;
}

export function setCookieConsent(decision: CookieConsentDecision): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, decision);
  } catch {
    // Private mode / blocked storage — preference may not persist.
  }
}
