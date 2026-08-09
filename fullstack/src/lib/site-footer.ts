export const FOOTER_BRAND_LINE_ONE = "@ 2026 NotYourManga";

export const FOOTER_BRAND_LINE_TWO =
  "Discover manga, organise your list, track progress, rate and discuss.";

export const FOOTER_GITHUB_URL = "https://github.com/kawnae/";

export const FOOTER_LINKEDIN_URL = "https://www.linkedin.com/in/hong-dat-cao/";

const FOOTER_EXCLUDED_PREFIXES = [
  "/sign-in",
  "/sign-up",
  "/forgot-password",
  "/auth",
  "/onboarding",
  "/settings",
  "/admin",
  "/healthz",
] as const;

/** Returns false for private application areas and health routes. */
export function shouldShowSiteFooter(pathname: string): boolean {
  if (!pathname || pathname === "/healthz") return false;

  for (const prefix of FOOTER_EXCLUDED_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return false;
    }
  }

  return true;
}
