import { buildContentSecurityPolicy } from "./csp.server.ts";
import {
  getCspMode,
  getR2S3Origin,
  getSupabaseOrigin,
  isDevelopmentRuntime,
  isProductionRuntime,
} from "./security-config.server.ts";

export type SecurityHeaderKind =
  "document" | "server-fn" | "media-public" | "media-private" | "error";

export type BuildSecurityHeadersInput = {
  kind: SecurityHeaderKind;
  nonce: string;
  /** HTTPS production responses only receive HSTS. */
  isHttps: boolean;
  /**
   * Optional overrides for tests. When omitted, runtime detection decides.
   * Prefer omitting in production code paths.
   */
  production?: boolean;
  development?: boolean;
  cspMode?: "report-only" | "enforce";
  supabaseOrigin?: string | null;
  r2S3Origin?: string | null;
  includeTurnstile?: boolean;
  includeGoogleFonts?: boolean;
};

export const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
  "serial=()",
  "bluetooth=()",
  "accelerometer=()",
  "gyroscope=()",
  "magnetometer=()",
  "display-capture=()",
  // Reader may enter fullscreen on self.
  "fullscreen=(self)",
].join(", ");

/**
 * Resolve whether the development CSP branch is allowed.
 * Development is opt-in; production is the default when uncertain.
 */
export function resolveCspDevelopment(
  input: Pick<BuildSecurityHeadersInput, "development" | "production">,
): boolean {
  if (typeof input.development === "boolean") {
    // Explicit override (tests). Still refuse development when production is forced.
    if (input.production === true && input.development === true) {
      return false;
    }
    return input.development;
  }
  if (input.production === true) return false;
  if (input.production === false) return true;
  return isDevelopmentRuntime();
}

/**
 * Build security headers for a response category.
 * Does not set Cache-Control — callers / cache middleware own caching.
 */
export function buildSecurityHeaders(
  input: BuildSecurityHeadersInput,
): Record<string, string> {
  const development = resolveCspDevelopment(input);
  const production =
    typeof input.production === "boolean"
      ? input.production && !development
      : isProductionRuntime();
  const cspMode = input.cspMode ?? getCspMode();

  const csp = buildContentSecurityPolicy({
    mode: cspMode,
    nonce: input.nonce,
    development,
    supabaseOrigin:
      input.supabaseOrigin !== undefined
        ? input.supabaseOrigin
        : getSupabaseOrigin(),
    r2S3Origin:
      input.r2S3Origin !== undefined ? input.r2S3Origin : getR2S3Origin(),
    includeTurnstile: input.includeTurnstile ?? true,
    includeGoogleFonts: input.includeGoogleFonts ?? false,
  });

  const headers: Record<string, string> = {
    [csp.headerName]: csp.value,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": PERMISSIONS_POLICY,
    "X-Frame-Options": "DENY",
    "X-Permitted-Cross-Domain-Policies": "none",
    // Compatible with Google OAuth popups/redirects and Turnstile frames.
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
  };

  if (input.kind === "media-public") {
    headers["Cross-Origin-Resource-Policy"] = "cross-origin";
  } else {
    headers["Cross-Origin-Resource-Policy"] = "same-origin";
  }

  if (production && input.isHttps) {
    headers["Strict-Transport-Security"] =
      "max-age=31536000; includeSubDomains; preload";
  }

  return headers;
}

export function applySecurityHeadersToResponse(
  response: Response,
  headers: Record<string, string>,
): Response {
  const next = new Headers(response.headers);
  for (const [name, value] of Object.entries(headers)) {
    // Do not clobber media cache-control or content-type.
    if (name.toLowerCase() === "cache-control" && next.has("cache-control")) {
      continue;
    }
    next.set(name, value);
  }
  // Strip version-revealing headers if present.
  next.delete("x-powered-by");
  next.delete("server");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: next,
  });
}

export function createRequestNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function resolveRequestId(request: Request): string {
  const ray = request.headers.get("cf-ray")?.trim();
  if (ray && ray.length <= 64 && /^[A-Za-z0-9-]+$/.test(ray)) {
    return ray;
  }
  return crypto.randomUUID();
}

export function isHttpsRequest(request: Request): boolean {
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}
