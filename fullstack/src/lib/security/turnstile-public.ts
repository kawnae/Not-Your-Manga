import {
  TURNSTILE_LOCAL_DEV_BYPASS_TOKEN,
  TURNSTILE_TEST_SITE_KEY_PASS,
} from "./turnstile.schemas";

/** Browser-safe Turnstile constants (no secrets). */
export const TURNSTILE_SCRIPT_ORIGIN = "https://challenges.cloudflare.com";

export function getPublicTurnstileSiteKey(): string | null {
  const key = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  return key || null;
}

/**
 * True when Vite is in DEV and the public site key is Cloudflare's always-pass
 * test key — signals local offline bypass (no Cloudflare widget required).
 */
export function isTurnstileLocalTestMode(): boolean {
  if (!import.meta.env.DEV) return false;
  return getPublicTurnstileSiteKey() === TURNSTILE_TEST_SITE_KEY_PASS;
}

export function getLocalTurnstileBypassToken(): string | null {
  return isTurnstileLocalTestMode() ? TURNSTILE_LOCAL_DEV_BYPASS_TOKEN : null;
}
