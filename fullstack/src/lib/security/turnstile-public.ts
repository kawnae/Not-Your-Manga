/** Browser-safe Turnstile constants (no secrets). */
export const TURNSTILE_SCRIPT_ORIGIN = "https://challenges.cloudflare.com";

export function getPublicTurnstileSiteKey(): string | null {
  const key = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim();
  return key || null;
}
