/** Normalize pathnames for client auth snapshot caching. */
export function routeAccessCacheKey(pathname: string): string {
  if (pathname === "/admin/sign-in") return pathname;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return "/admin";
  }

  const authEntry =
    pathname === "/sign-in" ||
    pathname === "/sign-up" ||
    pathname === "/forgot-password" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/onboarding/");

  if (authEntry) return pathname;

  // Reuse one auth snapshot for normal app pages (/ ↔ /library, /browse, etc.).
  return "@session";
}
