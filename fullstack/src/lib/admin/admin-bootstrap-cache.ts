type AdminBootstrapSuccess = {
  ok: true;
  notice: string;
};

type CacheEntry = {
  expiresAt: number;
  value: AdminBootstrapSuccess;
};

const TTL_MS = 60_000;

let clientCache: CacheEntry | null = null;

function isClient(): boolean {
  return typeof document !== "undefined";
}

/** Client-only cache for successful admin bootstrap checks between portal tabs. */
export function readAdminBootstrapCache(): AdminBootstrapSuccess | null {
  if (!isClient() || !clientCache) return null;
  if (Date.now() > clientCache.expiresAt) {
    clientCache = null;
    return null;
  }
  return clientCache.value;
}

export function writeAdminBootstrapCache(value: AdminBootstrapSuccess): void {
  if (!isClient()) return;
  clientCache = { value, expiresAt: Date.now() + TTL_MS };
}

export function invalidateAdminBootstrapCache(): void {
  clientCache = null;
}
