export const FOOTER_BRAND_LINE_ONE = "@ 2026 NotYourManga";

export const FOOTER_BRAND_LINE_TWO =
  "Explore and read weekly updated mangas \u2014 only the ones I have read.";

export const FOOTER_GITHUB_URL = "https://github.com/kawnae/";

export const FOOTER_LINKEDIN_URL = "https://www.linkedin.com/in/hong-dat-cao/";

const FOOTER_EXCLUDED_PREFIXES = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/auth",
  "/onboarding",
  "/settings/security",
  "/admin",
  "/media",
  "/healthz",
] as const;

/** Returns false for auth, admin, reader, media, and health routes. */
export function shouldShowSiteFooter(pathname: string): boolean {
  if (!pathname || pathname === "/healthz") return false;

  for (const prefix of FOOTER_EXCLUDED_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return false;
    }
  }

  if (/^\/manga\/[^/]+\/chapter\/[^/]+/.test(pathname)) {
    return false;
  }

  return true;
}
