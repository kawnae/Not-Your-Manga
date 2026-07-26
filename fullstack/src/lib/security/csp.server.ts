export type CspBuildInput = {
  mode: "report-only" | "enforce";
  nonce: string;
  /** When true, allow Vite HMR / eval needed for local `vite dev`. Never used in production. */
  development: boolean;
  supabaseOrigin: string | null;
  r2S3Origin: string | null;
  includeTurnstile: boolean;
  includeGoogleFonts: boolean;
};

export type BuiltCsp = {
  headerName: "Content-Security-Policy" | "Content-Security-Policy-Report-Only";
  value: string;
  directives: Record<string, string[]>;
};

function quoteNonce(nonce: string): string {
  // CSP nonce values must not contain quotes; strip defensively.
  const safe = nonce.replaceAll("'", "").replaceAll('"', "");
  return `'nonce-${safe}'`;
}

/**
 * Build a route-compatible CSP.
 *
 * Script policy:
 * - Production: nonce + strict-dynamic (no unsafe-eval, no unsafe-inline scripts).
 * - Development: separate weaker policy for Vite HMR (documented; never used in prod).
 *
 * Style policy:
 * - 'unsafe-inline' is required for React style attributes and documented.
 * - Google Fonts CSS origin allowed when includeGoogleFonts is true.
 *
 * TanStack Start emits inline dehydration scripts that receive router.options.ssr.nonce
 * when the app sets it from the request-scoped nonce (see router.tsx + request context).
 */
export function buildContentSecurityPolicy(input: CspBuildInput): BuiltCsp {
  if (!input.nonce || input.nonce.length < 16) {
    throw new Error("CSP nonce must be a non-empty high-entropy value.");
  }

  if (input.development) {
    return buildDevelopmentCsp(input);
  }

  const nonceToken = quoteNonce(input.nonce);

  const scriptSrc = [
    "'self'",
    nonceToken,
    "'strict-dynamic'",
    ...(input.includeTurnstile ? ["https://challenges.cloudflare.com"] : []),
  ];

  const styleSrc = [
    "'self'",
    "'unsafe-inline'", // React inline style attributes + chart theme CSS vars
    ...(input.includeGoogleFonts ? ["https://fonts.googleapis.com"] : []),
  ];

  const fontSrc = [
    "'self'",
    "data:",
    ...(input.includeGoogleFonts ? ["https://fonts.gstatic.com"] : []),
  ];

  const imgSrc = ["'self'", "data:", "blob:"];

  const connectSrc = ["'self'"];
  if (input.supabaseOrigin) connectSrc.push(input.supabaseOrigin);
  if (input.r2S3Origin) connectSrc.push(input.r2S3Origin);
  if (input.includeTurnstile) {
    connectSrc.push("https://challenges.cloudflare.com");
  }

  const frameSrc = input.includeTurnstile
    ? ["'self'", "https://challenges.cloudflare.com"]
    : ["'none'"];

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "base-uri": ["'none'"],
    "object-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "form-action": ["'self'"],
    "manifest-src": ["'self'"],
    "img-src": imgSrc,
    "font-src": fontSrc,
    "style-src": styleSrc,
    "script-src": scriptSrc,
    "connect-src": connectSrc,
    "frame-src": frameSrc,
    "worker-src": ["'self'", "blob:"],
    "upgrade-insecure-requests": [],
  };

  return {
    headerName:
      input.mode === "enforce"
        ? "Content-Security-Policy"
        : "Content-Security-Policy-Report-Only",
    value: serializeCsp(directives),
    directives,
  };
}

function buildDevelopmentCsp(input: CspBuildInput): BuiltCsp {
  const nonceToken = quoteNonce(input.nonce);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "base-uri": ["'none'"],
    "object-src": ["'none'"],
    "frame-ancestors": ["'none'"],
    "form-action": ["'self'"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
    "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
    // Vite HMR requires unsafe-eval; never enable this branch in production.
    "script-src": [
      "'self'",
      "'unsafe-eval'",
      nonceToken,
      "https://challenges.cloudflare.com",
    ],
    "connect-src": [
      "'self'",
      "ws:",
      "wss:",
      "http://localhost:*",
      "http://127.0.0.1:*",
      ...(input.supabaseOrigin ? [input.supabaseOrigin] : []),
      ...(input.r2S3Origin ? [input.r2S3Origin] : []),
      "https://challenges.cloudflare.com",
    ],
    "frame-src": ["'self'", "https://challenges.cloudflare.com"],
  };

  return {
    headerName:
      input.mode === "enforce"
        ? "Content-Security-Policy"
        : "Content-Security-Policy-Report-Only",
    value: serializeCsp(directives),
    directives,
  };
}

export function serializeCsp(directives: Record<string, string[]>): string {
  return Object.entries(directives)
    .map(([name, values]) => {
      if (values.length === 0) return name;
      return `${name} ${values.join(" ")}`;
    })
    .join("; ");
}

export function cspHasUnsafeEval(value: string): boolean {
  return /(?:^|;)\s*script-src[^;]*'unsafe-eval'/i.test(value);
}

export function cspHasUnsafeInlineScript(value: string): boolean {
  const script = value.match(/(?:^|;)\s*script-src([^;]*)/i)?.[1] ?? "";
  return /'unsafe-inline'/.test(script);
}
