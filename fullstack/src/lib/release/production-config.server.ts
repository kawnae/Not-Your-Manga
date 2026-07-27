import { z } from "zod";

import {
  getCspMode,
  isProductionRuntime,
} from "../security/security-config.server.ts";

export const EXPECTED_PRODUCTION_APP_URL =
  "https://app.notyourmanga.workers.dev" as const;

export const EXPECTED_R2_BUCKET_NAME = "not-your-manga-media" as const;

/** Cloudflare Turnstile always-pass test site key — must never ship in production. */
export const TURNSTILE_TEST_SITE_KEY = "1x00000000000000000000AA";

/** Cloudflare Turnstile always-pass test secret — must never ship in production. */
export const TURNSTILE_TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";

export type ProductionConfigCheck = {
  name: string;
  ok: boolean;
  detail?: string;
};

type EnvLike = Record<string, string | undefined>;

function readViteEnv(name: string): string | undefined {
  try {
    const meta = import.meta as ImportMeta & {
      env?: Record<string, unknown>;
    };
    const value = meta.env?.[name];
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  } catch {
    return undefined;
  }
}

function parseAppUrl(raw: string | undefined): URL | null {
  if (!raw?.trim()) return null;
  try {
    return new URL(raw.trim());
  } catch {
    return null;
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

function readTurnstileSiteKeys(env: EnvLike): {
  publicKey: string | undefined;
  serverKey: string | undefined;
} {
  return {
    publicKey:
      env.VITE_TURNSTILE_SITE_KEY?.trim() ||
      env.TURNSTILE_SITE_KEY?.trim() ||
      readViteEnv("VITE_TURNSTILE_SITE_KEY"),
    serverKey: env.TURNSTILE_SITE_KEY?.trim(),
  };
}

function readTurnstileHostnames(env: EnvLike): string[] {
  const raw = env.TURNSTILE_HOSTNAMES?.trim();
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Validate production configuration without logging secret values.
 * Pass `strictAppUrl: false` for CI placeholder APP_URL checks.
 */
export function validateProductionConfig(
  env: EnvLike = process.env,
  options: { strictAppUrl?: boolean } = {},
): ProductionConfigCheck[] {
  const strictAppUrl = options.strictAppUrl ?? true;
  const checks: ProductionConfigCheck[] = [];

  const appUrl = parseAppUrl(env.APP_URL);
  checks.push({
    name: "APP_URL",
    ok: appUrl != null,
    detail: appUrl ? undefined : "Missing or invalid APP_URL",
  });

  if (appUrl) {
    const hostname = appUrl.hostname.toLowerCase();
    checks.push({
      name: "APP_URL_HTTPS",
      ok: appUrl.protocol === "https:",
      detail:
        appUrl.protocol === "https:" ? undefined : "APP_URL must use HTTPS",
    });
    checks.push({
      name: "APP_URL_NOT_LOCALHOST",
      ok: !isLocalHostname(hostname),
      detail: isLocalHostname(hostname)
        ? "APP_URL must not point to localhost"
        : hostname,
    });
    checks.push({
      name: "APP_URL_NO_PATH",
      ok:
        appUrl.pathname === "/" &&
        !appUrl.search &&
        !appUrl.hash &&
        !appUrl.username &&
        !appUrl.password,
      detail:
        appUrl.pathname === "/" && !appUrl.search && !appUrl.hash
          ? undefined
          : "APP_URL must be an origin without path, query, fragment, or credentials",
    });
    const normalized = appUrl.origin;
    checks.push({
      name: "APP_URL_NO_TRAILING_SLASH",
      ok: !env.APP_URL?.trim().endsWith("/"),
      detail: env.APP_URL?.trim().endsWith("/")
        ? "Remove trailing slash from APP_URL"
        : undefined,
    });
    if (strictAppUrl) {
      checks.push({
        name: "APP_URL_EXPECTED_ORIGIN",
        ok: normalized === EXPECTED_PRODUCTION_APP_URL,
        detail:
          normalized === EXPECTED_PRODUCTION_APP_URL
            ? EXPECTED_PRODUCTION_APP_URL
            : `Expected ${EXPECTED_PRODUCTION_APP_URL}`,
      });
    } else {
      checks.push({
        name: "APP_URL_EXPECTED_ORIGIN",
        ok: normalized.startsWith("https://"),
        detail: normalized,
      });
    }
  }

  const supabaseUrl =
    env.VITE_SUPABASE_URL?.trim() || readViteEnv("VITE_SUPABASE_URL");
  const supabaseParsed = supabaseUrl ? parseAppUrl(supabaseUrl) : null;
  checks.push({
    name: "VITE_SUPABASE_URL",
    ok:
      supabaseParsed != null &&
      supabaseParsed.protocol === "https:" &&
      supabaseParsed.hostname.endsWith(".supabase.co"),
    detail: supabaseParsed
      ? supabaseParsed.hostname
      : "Missing or invalid VITE_SUPABASE_URL",
  });

  const publishableKey =
    env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    readViteEnv("VITE_SUPABASE_PUBLISHABLE_KEY");
  checks.push({
    name: "VITE_SUPABASE_PUBLISHABLE_KEY",
    ok: Boolean(publishableKey),
    detail: publishableKey
      ? "present"
      : "Missing VITE_SUPABASE_PUBLISHABLE_KEY",
  });

  const secretKey = env.SUPABASE_SECRET_KEY?.trim();
  checks.push({
    name: "SUPABASE_SECRET_KEY",
    ok: Boolean(secretKey),
    detail: secretKey ? "present" : "Missing SUPABASE_SECRET_KEY",
  });

  checks.push({
    name: "SUPABASE_SECRET_NOT_PUBLIC",
    ok: !env.VITE_SUPABASE_SECRET_KEY?.trim(),
    detail: env.VITE_SUPABASE_SECRET_KEY
      ? "Remove VITE_SUPABASE_SECRET_KEY — secrets must not use VITE_"
      : "server-only",
  });

  const { publicKey: turnstilePublic, serverKey: turnstileServer } =
    readTurnstileSiteKeys(env);
  const turnstileSecret = env.TURNSTILE_SECRET_KEY?.trim();

  checks.push({
    name: "TURNSTILE_PUBLIC_SITE_KEY",
    ok: Boolean(turnstilePublic),
    detail: turnstilePublic ? "present" : "Missing Turnstile site key",
  });
  checks.push({
    name: "TURNSTILE_SECRET_KEY",
    ok: Boolean(turnstileSecret),
    detail: turnstileSecret ? "present" : "Missing TURNSTILE_SECRET_KEY",
  });

  if (turnstilePublic && turnstileServer) {
    checks.push({
      name: "TURNSTILE_SITE_KEY_ALIGNMENT",
      ok: turnstilePublic === turnstileServer,
      detail:
        turnstilePublic === turnstileServer
          ? "aligned"
          : "TURNSTILE_SITE_KEY and VITE_TURNSTILE_SITE_KEY must match",
    });
  }

  const hostnames = readTurnstileHostnames(env);
  const expectedHostname = "app.notyourmanga.workers.dev";
  checks.push({
    name: "TURNSTILE_HOSTNAMES",
    ok: hostnames.includes(expectedHostname),
    detail:
      hostnames.length > 0
        ? hostnames.join(", ")
        : "Missing TURNSTILE_HOSTNAMES",
  });
  checks.push({
    name: "TURNSTILE_HOSTNAMES_NO_LOCALHOST",
    ok: !hostnames.some((host) => isLocalHostname(host)),
    detail: hostnames.some((host) => isLocalHostname(host))
      ? "Remove localhost from TURNSTILE_HOSTNAMES in production"
      : "production hostnames only",
  });

  const useTestKeys = env.TURNSTILE_USE_TEST_KEYS?.trim();
  checks.push({
    name: "TURNSTILE_USE_TEST_KEYS",
    ok:
      !useTestKeys ||
      useTestKeys === "0" ||
      useTestKeys.toLowerCase() === "false",
    detail:
      !useTestKeys ||
      useTestKeys === "0" ||
      useTestKeys.toLowerCase() === "false"
        ? "disabled"
        : "TURNSTILE_USE_TEST_KEYS must be disabled in production",
  });

  checks.push({
    name: "TURNSTILE_NOT_TEST_SITE_KEY",
    ok: turnstilePublic !== TURNSTILE_TEST_SITE_KEY,
    detail:
      turnstilePublic === TURNSTILE_TEST_SITE_KEY
        ? "Replace Cloudflare test site key"
        : "non-test site key",
  });
  checks.push({
    name: "TURNSTILE_NOT_TEST_SECRET",
    ok: turnstileSecret !== TURNSTILE_TEST_SECRET_KEY,
    detail:
      turnstileSecret === TURNSTILE_TEST_SECRET_KEY
        ? "Replace Cloudflare test secret"
        : "non-test secret",
  });

  const r2AccountId = env.R2_ACCOUNT_ID?.trim();
  checks.push({
    name: "R2_ACCOUNT_ID",
    ok: Boolean(r2AccountId),
    detail: r2AccountId ? "present" : "Missing R2_ACCOUNT_ID",
  });

  const r2Bucket = env.R2_BUCKET_NAME?.trim();
  checks.push({
    name: "R2_BUCKET_NAME",
    ok: r2Bucket === EXPECTED_R2_BUCKET_NAME,
    detail: r2Bucket ?? "Missing R2_BUCKET_NAME",
  });

  const r2AccessKey = env.R2_ACCESS_KEY_ID?.trim();
  const r2Secret = env.R2_SECRET_ACCESS_KEY?.trim();
  checks.push({
    name: "R2_ACCESS_KEY_ID",
    ok: Boolean(r2AccessKey),
    detail: r2AccessKey ? "present" : "Missing R2_ACCESS_KEY_ID",
  });
  checks.push({
    name: "R2_SECRET_ACCESS_KEY",
    ok: Boolean(r2Secret),
    detail: r2Secret ? "present" : "Missing R2_SECRET_ACCESS_KEY",
  });

  checks.push({
    name: "R2_SECRETS_NOT_PUBLIC",
    ok:
      !env.VITE_R2_ACCESS_KEY_ID?.trim() &&
      !env.VITE_R2_SECRET_ACCESS_KEY?.trim(),
    detail: "server-only",
  });

  checks.push({
    name: "MEDIA_BUCKET_BINDING",
    ok: Boolean(env.MEDIA_BUCKET) || r2Bucket === EXPECTED_R2_BUCKET_NAME,
    detail: env.MEDIA_BUCKET
      ? "Worker binding present"
      : "Configured via wrangler r2_buckets",
  });

  const cspMode = (() => {
    try {
      return getCspMode(env);
    } catch (error) {
      checks.push({
        name: "CSP_MODE",
        ok: false,
        detail: error instanceof Error ? error.message : "Invalid CSP_MODE",
      });
      return null;
    }
  })();

  if (cspMode) {
    checks.push({
      name: "CSP_MODE",
      ok: cspMode === "enforce",
      detail: cspMode,
    });
  }

  checks.push({
    name: "PRODUCTION_RUNTIME_DETECTION",
    ok: isProductionRuntime(env),
    detail: isProductionRuntime(env)
      ? "production CSP path"
      : "Runtime would select development CSP",
  });

  checks.push({
    name: "DEBUG_FLAGS_DISABLED",
    ok:
      env.DEBUG?.trim() !== "1" &&
      env.DEBUG?.toLowerCase() !== "true" &&
      env.VITE_DEBUG?.trim() !== "1" &&
      env.VITE_DEBUG?.toLowerCase() !== "true",
    detail: "no debug flags",
  });

  return checks;
}

export function formatProductionConfigReport(
  checks: ProductionConfigCheck[],
): string {
  const lines = checks.map((check) => {
    const status = check.ok ? "PASS" : "FAIL";
    const detail = check.detail ? ` — ${check.detail}` : "";
    return `${status}\t${check.name}${detail}`;
  });
  const failed = checks.filter((check) => !check.ok).length;
  lines.push("");
  lines.push(
    failed === 0
      ? "All production configuration checks passed."
      : `${failed} production configuration check(s) failed.`,
  );
  return lines.join("\n");
}

export function assertProductionConfig(
  env: EnvLike = process.env,
  options: { strictAppUrl?: boolean } = {},
): void {
  const checks = validateProductionConfig(env, options);
  const failed = checks.filter((check) => !check.ok);
  if (failed.length > 0) {
    throw new Error(formatProductionConfigReport(checks));
  }
}
