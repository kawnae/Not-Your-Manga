import { getProductionAppUrl } from "./public-url.ts";

export function buildRobotsTxt(): string {
  const origin = getProductionAppUrl();
  return [
    "User-agent: *",
    "Allow: /",
    "Allow: /manga/",
    "Disallow: /sign-in",
    "Disallow: /sign-up",
    "Disallow: /forgot-password",
    "Disallow: /auth/",
    "Disallow: /onboarding/",
    "Disallow: /library",
    "Disallow: /settings/",
    "Disallow: /admin",
    "Disallow: /admin/",
    "Disallow: /_serverFn/",
    "Disallow: /healthz",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}
