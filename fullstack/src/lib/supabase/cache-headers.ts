/**
 * Cache / Vary helpers for auth-sensitive responses.
 * Pure — safe to unit test without the request runtime.
 */

export const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Expires: "0",
  Pragma: "no-cache",
} as const;

export const AUTH_VARY_TOKENS = ["Cookie", "Authorization"] as const;

/** Merge Vary tokens without dropping existing values. */
export function mergeVaryHeader(
  existing: string | null | undefined,
  required: readonly string[],
): string {
  const parts = new Set<string>();

  for (const token of (existing ?? "").split(",")) {
    const trimmed = token.trim();
    if (trimmed) parts.add(trimmed);
  }

  for (const token of required) {
    const trimmed = token.trim();
    if (trimmed) parts.add(trimmed);
  }

  return Array.from(parts).join(", ");
}

/**
 * Apply a header map to a response writer.
 * Vary is merged; other headers are set as provided (Supabase setAll contract).
 */
export function applyResponseHeaderMap(
  headers: Record<string, string>,
  setHeader: (name: string, value: string) => void,
  getHeader: (name: string) => string | undefined,
): void {
  for (const [name, value] of Object.entries(headers)) {
    if (name.toLowerCase() === "vary") {
      const required = value
        .split(",")
        .map((token) => token.trim())
        .filter(Boolean);
      setHeader(
        "Vary",
        mergeVaryHeader(getHeader("vary") ?? getHeader("Vary"), required),
      );
      continue;
    }

    setHeader(name, value);
  }
}

/** Ensure private/no-store + Vary Cookie,Authorization are present. */
export function buildPrivateNoStoreHeaderUpdates(
  getHeader: (name: string) => string | undefined,
): Record<string, string> {
  return {
    ...PRIVATE_NO_STORE_HEADERS,
    Vary: mergeVaryHeader(
      getHeader("vary") ?? getHeader("Vary"),
      AUTH_VARY_TOKENS,
    ),
  };
}

/**
 * Paths that are public static assets — keep useful caching.
 * Everything else that goes through SSR / server fns is identity-sensitive
 * because the root layout resolves the current user.
 */
export function isPublicStaticAssetPath(pathname: string): boolean {
  if (pathname === "/favicon.ico") return true;
  if (pathname.startsWith("/assets/")) return true;
  return /\.(?:js|css|map|ico|png|jpe?g|gif|webp|svg|woff2?|ttf|txt)$/i.test(
    pathname,
  );
}

export function shouldProtectSessionResponse(input: {
  pathname: string;
  handlerType?: string;
}): boolean {
  if (input.handlerType === "serverFn") return true;
  if (isPublicStaticAssetPath(input.pathname)) return false;
  return true;
}
