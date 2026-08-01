import { z } from "zod";

export const TURNSTILE_ACTIONS = [
  "user_sign_in",
  "admin_sign_in",
  "sign_up",
  "forgot_password",
  "resend_confirmation",
] as const;

export type TurnstileAction = (typeof TURNSTILE_ACTIONS)[number];

export const turnstileActionSchema = z.enum(TURNSTILE_ACTIONS);

/** Cloudflare Turnstile response tokens are opaque; keep length-bounded. */
export const turnstileTokenSchema = z
  .string()
  .trim()
  .min(1, "Verification required.")
  .max(2048, "Verification token is invalid.");

export const turnstileFieldSchema = z
  .object({
    turnstileToken: turnstileTokenSchema,
    turnstileAction: turnstileActionSchema,
  })
  .strict();

/** Documented Cloudflare test keys for local development only. */
export const TURNSTILE_TEST_SITE_KEY_PASS = "1x00000000000000000000AA";
export const TURNSTILE_TEST_SECRET_PASS = "1x0000000000000000000000000000000AA";

/**
 * Offline local-dev bypass token. Accepted only when
 * `TURNSTILE_USE_TEST_KEYS=1` in a development runtime — never in production.
 */
export const TURNSTILE_LOCAL_DEV_BYPASS_TOKEN = "nym-local-turnstile-bypass";
