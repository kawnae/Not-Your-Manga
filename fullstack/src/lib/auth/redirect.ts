/**
 * Allow only same-origin relative paths (open-redirect safe).
 */
export function safeInternalPath(
  candidate: unknown,
  fallback: string = "/",
): string {
  if (typeof candidate !== "string" || candidate.length === 0) {
    return fallback;
  }

  if (!candidate.startsWith("/") || candidate.startsWith("//")) {
    return fallback;
  }

  if (candidate.includes("://") || candidate.includes("\\")) {
    return fallback;
  }

  try {
    const resolved = new URL(candidate, "https://nym.invalid");
    if (resolved.origin !== "https://nym.invalid") {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}
