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

  if (
    candidate.includes("\0") ||
    candidate.includes("\r") ||
    candidate.includes("\n")
  ) {
    return fallback;
  }

  const lowered = candidate.trim().toLowerCase();
  if (
    lowered.startsWith("javascript:") ||
    lowered.startsWith("data:") ||
    lowered.startsWith("vbscript:")
  ) {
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

    let decodedPathname = resolved.pathname;
    // Decode repeatedly to catch nested encoding (/%252f%252f…).
    for (let i = 0; i < 3; i += 1) {
      try {
        const next = decodeURIComponent(decodedPathname);
        if (next === decodedPathname) break;
        decodedPathname = next;
      } catch {
        return fallback;
      }
    }

    if (!decodedPathname.startsWith("/") || decodedPathname.startsWith("//")) {
      return fallback;
    }

    if (decodedPathname.includes("\\") || decodedPathname.includes("://")) {
      return fallback;
    }

    const path = `${resolved.pathname}${resolved.search}${resolved.hash}`;
    if (!path.startsWith("/") || path.startsWith("//")) {
      return fallback;
    }

    return path;
  } catch {
    return fallback;
  }
}
