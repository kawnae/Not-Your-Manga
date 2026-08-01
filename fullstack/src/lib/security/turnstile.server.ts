import { getRequestIP } from "@tanstack/react-start/server";

import {
  getAppOrigin,
  isDevelopmentRuntime,
} from "./security-config.server.ts";
import { TurnstileError } from "./turnstile.errors.ts";
import {
  TURNSTILE_LOCAL_DEV_BYPASS_TOKEN,
  TURNSTILE_TEST_SECRET_PASS,
  type TurnstileAction,
} from "./turnstile.schemas.ts";

const SITEVERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";

type SiteverifyResult = {
  success?: boolean;
  action?: string;
  hostname?: string;
  "error-codes"?: string[];
  challenge_ts?: string;
};

export type VerifyTurnstileInput = {
  token: string;
  action: TurnstileAction;
  /** Optional override for tests. */
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
};

function getTurnstileSecret(env: NodeJS.ProcessEnv): string | null {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (secret) return secret;
  // Documented local test adapter — only when NODE_ENV is not production.
  if (isDevelopmentRuntime(env) && env.TURNSTILE_USE_TEST_KEYS === "1") {
    return TURNSTILE_TEST_SECRET_PASS;
  }
  return null;
}

/**
 * Hostnames accepted from siteverify.
 * Production must NOT include localhost.
 */
export function getTurnstileExpectedHostnames(
  env: NodeJS.ProcessEnv = process.env,
): Set<string> {
  const hosts = new Set<string>();
  const configured = env.TURNSTILE_HOSTNAMES?.split(",") ?? [];
  for (const raw of configured) {
    const host = raw.trim().toLowerCase();
    if (host) hosts.add(host);
  }

  const appOrigin = getAppOrigin(env);
  if (appOrigin) {
    try {
      hosts.add(new URL(appOrigin).hostname.toLowerCase());
    } catch {
      // ignore
    }
  }

  if (isDevelopmentRuntime(env)) {
    hosts.add("localhost");
    hosts.add("127.0.0.1");
  }

  return hosts;
}

export function getTurnstileSiteKey(
  env: NodeJS.ProcessEnv = process.env,
): string | null {
  const key =
    env.VITE_TURNSTILE_SITE_KEY?.trim() ||
    env.TURNSTILE_SITE_KEY?.trim() ||
    null;
  if (key) return key;
  if (isDevelopmentRuntime(env) && env.TURNSTILE_USE_TEST_KEYS === "1") {
    return "1x00000000000000000000AA";
  }
  return null;
}

/**
 * Verify a Turnstile token server-side. Fail closed in production.
 * Never log the token or verification payload.
 */
export async function verifyTurnstileToken(
  input: VerifyTurnstileInput,
): Promise<void> {
  const env = input.env ?? process.env;
  const token = input.token?.trim() ?? "";
  if (!token || token.length > 2048) {
    throw new TurnstileError("missing");
  }

  // Offline local bypass — never available when NODE_ENV/APP_URL look like production.
  if (
    isDevelopmentRuntime(env) &&
    env.TURNSTILE_USE_TEST_KEYS === "1" &&
    token === TURNSTILE_LOCAL_DEV_BYPASS_TOKEN
  ) {
    return;
  }

  const secret = getTurnstileSecret(env);
  if (!secret) {
    if (isDevelopmentRuntime(env)) {
      throw new TurnstileError(
        "misconfigured",
        "Turnstile is not configured. Set TURNSTILE_SECRET_KEY or TURNSTILE_USE_TEST_KEYS=1 for local development.",
      );
    }
    throw new TurnstileError("misconfigured");
  }

  const expectedHostnames = getTurnstileExpectedHostnames(env);
  if (expectedHostnames.size === 0) {
    throw new TurnstileError("misconfigured");
  }

  let remoteip = "";
  try {
    remoteip = getRequestIP({ xForwardedFor: true }) ?? "";
  } catch {
    remoteip = "";
  }

  const body = new URLSearchParams({
    secret,
    response: token,
  });
  if (remoteip) body.set("remoteip", remoteip);

  const fetchImpl = input.fetchImpl ?? fetch;
  let result: SiteverifyResult;
  try {
    const response = await fetchImpl(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      throw new TurnstileError("provider");
    }
    result = (await response.json()) as SiteverifyResult;
  } catch (error) {
    if (error instanceof TurnstileError) throw error;
    throw new TurnstileError("provider");
  }

  if (!result.success) {
    throw new TurnstileError("invalid");
  }

  if (result.action !== input.action) {
    throw new TurnstileError("action_mismatch");
  }

  const hostname = (result.hostname ?? "").toLowerCase();
  if (!hostname || !expectedHostnames.has(hostname)) {
    throw new TurnstileError("hostname_mismatch");
  }
}
