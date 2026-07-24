import { z } from "zod";

const secretEnvSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(1),
});

const appUrlSchema = z.string().url();

/**
 * Server-only secret key. Required for username→email login resolution.
 * Do not import this module from browser code.
 */
export function getSecretSupabaseEnv(): { SUPABASE_SECRET_KEY: string } | null {
  const raw = process.env.SUPABASE_SECRET_KEY;
  if (!raw) return null;

  const parsed = secretEnvSchema.safeParse({ SUPABASE_SECRET_KEY: raw });
  if (!parsed.success) return null;
  return parsed.data;
}

/**
 * Public application origin for auth redirects (email confirmation, future OAuth).
 * Prefer APP_URL; fall back to VITE_APP_URL for local convenience.
 */
export function getAppUrl(): string {
  const raw = process.env.APP_URL ?? process.env.VITE_APP_URL;
  const parsed = appUrlSchema.safeParse(raw);

  if (!parsed.success) {
    throw new Error(
      "Missing or invalid APP_URL. Set APP_URL to your app origin (e.g. http://localhost:8080).",
    );
  }

  return parsed.data.replace(/\/$/, "");
}
