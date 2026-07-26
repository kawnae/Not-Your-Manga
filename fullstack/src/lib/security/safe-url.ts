/**
 * Reject unsafe URL protocols for hrefs / image sources.
 * Application image URLs must be `/media/...` paths or trusted internal assets.
 */

const UNSAFE_PROTOCOL = /^(?:javascript|data|vbscript|blob):/i;

export function isSafeAppPath(candidate: unknown): boolean {
  if (typeof candidate !== "string" || candidate.length === 0) return false;
  if (UNSAFE_PROTOCOL.test(candidate.trim())) return false;
  if (!candidate.startsWith("/")) return false;
  if (candidate.startsWith("//")) return false;
  if (candidate.includes("\\") || candidate.includes("\0")) return false;
  return true;
}

export function isSafeMediaPath(candidate: unknown): boolean {
  if (!isSafeAppPath(candidate)) return false;
  const path = String(candidate).split("?")[0]?.split("#")[0] ?? "";
  return (
    path.startsWith("/media/covers/") ||
    path.startsWith("/media/pages/") ||
    path.startsWith("/assets/") ||
    path === "/favicon.ico"
  );
}

export function rejectUnsafeUrl(candidate: unknown): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  if (UNSAFE_PROTOCOL.test(trimmed)) return null;
  if (trimmed.startsWith("//")) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(trimmed) && !trimmed.startsWith("/")) {
    // Absolute non-path URLs are not allowed for app-controlled media.
    return null;
  }
  if (!isSafeAppPath(trimmed)) return null;
  return trimmed;
}

/** Escape text for rare HTML embedding cases (React text nodes already escape). */
export function escapeHtmlText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
