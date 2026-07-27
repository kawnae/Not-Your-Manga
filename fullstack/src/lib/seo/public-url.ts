export const PRODUCTION_APP_URL =
  "https://app.notyourmanga.workers.dev" as const;

export const NOINDEX_ROBOTS = "noindex, nofollow" as const;

/** Production Workers origin for robots.txt and sitemap.xml. */
export function getProductionAppUrl(): string {
  return PRODUCTION_APP_URL;
}

/**
 * Trusted public origin for metadata and canonical URLs.
 * Uses build-time `VITE_APP_URL` when set; otherwise production URL in prod builds.
 * Never derives origin from an incoming Host header.
 */
export function getPublicSiteOrigin(): string {
  const metaEnv = (
    import.meta as ImportMeta & { env?: Record<string, unknown> }
  ).env;
  const fromVite = metaEnv?.VITE_APP_URL;
  if (typeof fromVite === "string" && fromVite.trim()) {
    try {
      const url = new URL(fromVite.trim());
      if (url.protocol === "https:" || metaEnv?.DEV === true) {
        return url.origin;
      }
    } catch {
      // fall through
    }
  }

  if (metaEnv?.PROD === true) {
    return PRODUCTION_APP_URL;
  }

  return "http://localhost:8080";
}

/** Build an absolute public URL from a root-relative path. */
export function toAbsolutePublicUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getPublicSiteOrigin()}${normalized}`;
}

/** Escape text for XML sitemap and similar outputs. */
export function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
