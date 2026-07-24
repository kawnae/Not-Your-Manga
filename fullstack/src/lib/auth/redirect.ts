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

    let decodedPathname: string;
    try {
      decodedPathname = decodeURIComponent(resolved.pathname);
    } catch {
      return fallback;
    }

    // Reject protocol-relative results after decoding (e.g. /%2f%2fevil.com).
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
