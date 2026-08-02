import type { RouteAccessSnapshot } from "@/lib/auth/route-access";

/**
 * Client-only cache for root `beforeLoad` auth context.
 *
 * TanStack Router re-runs root `beforeLoad` on every navigation — including
 * search-only tab/section changes. That server round-trip is why the URL felt
 * slower than local UI state. Cache by pathname so `?tab=` / `?section=`
 * updates stay instant (same idea as comic reader sites), while pathname
 * changes still refetch (login → /library must not reuse signed_out).
 *
 * Never use this on the server — Workers can reuse isolates across requests.
 */

type CacheEntry = {
  pathname: string;
  snapshot: RouteAccessSnapshot;
};

let clientCache: CacheEntry | null = null;

function isClient(): boolean {
  return typeof document !== "undefined";
}

export function readRouteAccessCache(
  pathname: string,
): RouteAccessSnapshot | null {
  if (!isClient() || !clientCache) return null;
  if (clientCache.pathname !== pathname) return null;
  return clientCache.snapshot;
}

export function writeRouteAccessCache(
  pathname: string,
  snapshot: RouteAccessSnapshot,
): void {
  if (!isClient()) return;
  clientCache = { pathname, snapshot };
}

/** Call after sign-in, sign-out, profile completion, account deletion, etc. */
export function invalidateRouteAccessCache(): void {
  clientCache = null;
}
