import { z } from "zod";

export const CSP_MODES = ["report-only", "enforce"] as const;
export type CspMode = (typeof CSP_MODES)[number];

const cspModeSchema = z.enum(CSP_MODES);

type EnvLike = Record<string, string | undefined>;

/**
 * CSP rollout mode.
 * Invalid values fail closed to report-only (never silently to a weak policy).
 * Production must set CSP_MODE explicitly; missing → report-only.
 */
export function getCspMode(env: EnvLike = process.env): CspMode {
  const raw = env.CSP_MODE?.trim();
  if (!raw) return "report-only";
  const parsed = cspModeSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(
      `Invalid CSP_MODE "${raw}". Expected "report-only" or "enforce".`,
    );
  }
  return parsed.data;
}

function readViteEnvFlag(name: "PROD" | "DEV"): boolean | undefined {
  try {
    const meta = import.meta as ImportMeta & {
      env?: Record<string, unknown>;
    };
    const value = meta.env?.[name];
    if (typeof value === "boolean") return value;
    if (value === "true") return true;
    if (value === "false") return false;
    return undefined;
  } catch {
    return undefined;
  }
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host.endsWith(".localhost")
  );
}

function isLocalAppUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    return isLocalHostname(new URL(raw).hostname);
  } catch {
    return false;
  }
}

function isHttpsProductionAppUrl(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !isLocalHostname(url.hostname);
  } catch {
    return false;
  }
}

/**
 * Development CSP is **opt-in only**.
 *
 * Cloudflare Workers often leave `NODE_ENV` unset at runtime. Treating
 * `NODE_ENV !== "production"` as development previously selected the Vite HMR
 * CSP (unsafe-eval, localhost, ws:) on the live Worker — never do that again.
 *
 * Positive development signals (any one):
 * - Vite `import.meta.env.DEV === true` (local `vite dev`)
 * - APP_URL / VITE_APP_URL is a localhost URL (wins over NODE_ENV=production —
 *   Vite/Nitro SSR often sets NODE_ENV=production even during `vite dev`)
 * - `NODE_ENV === "development"`
 *
 * Positive production signals:
 * - Vite `import.meta.env.PROD === true` (production `vite build` artifact)
 * - HTTPS non-localhost APP_URL
 * - `NODE_ENV === "production"` (only when APP_URL is not local)
 *
 * Uncertain ⇒ production CSP (fail closed; never silently weaken).
 */
export function isDevelopmentRuntime(env: EnvLike = process.env): boolean {
  const viteDev = readViteEnvFlag("DEV");
  if (viteDev === true) return true;

  // Local APP_URL must win over NODE_ENV=production — otherwise local auth
  // (Turnstile test keys, rate-limit skip) silently behaves like production.
  if (isLocalAppUrl(env.APP_URL ?? env.VITE_APP_URL)) return true;

  const viteProd = readViteEnvFlag("PROD");
  if (viteProd === true) return false;

  if (isHttpsProductionAppUrl(env.APP_URL ?? env.VITE_APP_URL)) return false;
  if (env.NODE_ENV === "production") return false;

  if (env.NODE_ENV === "development") return true;

  return false;
}

export function isProductionRuntime(env: EnvLike = process.env): boolean {
  return !isDevelopmentRuntime(env);
}

function readSupabaseUrl(env: EnvLike): string | undefined {
  if (env.VITE_SUPABASE_URL?.trim()) return env.VITE_SUPABASE_URL.trim();
  try {
    const meta = import.meta as ImportMeta & {
      env?: Record<string, unknown>;
    };
    const baked = meta.env?.VITE_SUPABASE_URL;
    if (typeof baked === "string" && baked.trim()) return baked.trim();
  } catch {
    // ignore
  }
  return undefined;
}

/** Exact Supabase project origin from public env, or null when unavailable. */
export function getSupabaseOrigin(env: EnvLike = process.env): string | null {
  const raw = readSupabaseUrl(env);
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

/** Exact R2 S3 API origin used for browser presigned PUTs. */
export function getR2S3Origin(env: EnvLike = process.env): string | null {
  const accountId = env.R2_ACCOUNT_ID?.trim();
  if (!accountId) return null;
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

export function getAppOrigin(env: EnvLike = process.env): string | null {
  const raw = env.APP_URL ?? env.VITE_APP_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

/**
 * Origins allowed for CSRF Origin / Referer checks.
 * Production pins to APP_URL. Development also allows localhost variants.
 */
export function getTrustedCsrfOrigins(env: EnvLike = process.env): string[] {
  const origins = new Set<string>();
  const appOrigin = getAppOrigin(env);
  if (appOrigin) origins.add(appOrigin);

  if (isDevelopmentRuntime(env)) {
    origins.add("http://localhost:8080");
    origins.add("http://127.0.0.1:8080");
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }

  return Array.from(origins);
}

export const TURNSTILE_SCRIPT_ORIGIN = "https://challenges.cloudflare.com";
export const TURNSTILE_FRAME_ORIGINS = [
  "https://challenges.cloudflare.com",
] as const;

/** Google Fonts used by the root document (documented CSP exception). */
export const GOOGLE_FONTS_STYLE_ORIGIN = "https://fonts.googleapis.com";
export const GOOGLE_FONTS_FONT_ORIGIN = "https://fonts.gstatic.com";
