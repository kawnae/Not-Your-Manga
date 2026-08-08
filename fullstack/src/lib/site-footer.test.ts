import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  FOOTER_BRAND_LINE_ONE,
  FOOTER_BRAND_LINE_TWO,
  FOOTER_GITHUB_URL,
  FOOTER_LINKEDIN_URL,
  shouldShowSiteFooter,
} from "./site-footer.ts";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

describe("site footer visibility", () => {
  it("shows the footer on public content routes", () => {
    for (const path of [
      "/",
      "/browse",
      "/information",
      "/manga/demo",
      "/library",
    ]) {
      assert.equal(shouldShowSiteFooter(path), true, path);
    }
  });

  it("hides the footer on excluded routes", () => {
    for (const path of [
      "/sign-in",
      "/sign-up",
      "/forgot-password",
      "/auth/callback",
      "/onboarding/profile",
      "/settings",
      "/settings/security",
      "/admin",
      "/admin/sign-in",
      "/media/covers/1",
      "/healthz",
      "/manga/demo/chapter/abc",
    ]) {
      assert.equal(shouldShowSiteFooter(path), false, path);
    }
  });
});

describe("site footer component contracts", () => {
  const footerSource = readSrc("components/SiteFooter.tsx");
  const constantsSource = readSrc("lib/site-footer.ts");

  it("renders exact brand copy lines", () => {
    assert.equal(FOOTER_BRAND_LINE_ONE, "@ 2026 NotYourManga");
    assert.equal(
      FOOTER_BRAND_LINE_TWO,
      "Explore and read weekly updated mangas \u2014 only the ones I have read.",
    );
    assert.match(footerSource, /FOOTER_BRAND_LINE_ONE/);
    assert.match(footerSource, /FOOTER_BRAND_LINE_TWO/);
    assert.match(constantsSource, /@ 2026 NotYourManga/);
  });

  it("renders the four navigation headings in order", () => {
    for (const heading of ["Discover", "Website", "Legal", "Socials"]) {
      assert.match(footerSource, new RegExp(`title="${heading}"`));
    }
  });

  it("renders discover links in required order with preload disabled", () => {
    assert.match(footerSource, /This week[\s\S]*Random[\s\S]*Browse all/);
    assert.match(
      footerSource,
      /to: "\/discover\/this-week"[\s\S]*preload: false/,
    );
    assert.match(footerSource, /to: "\/discover\/random"[\s\S]*preload: false/);
    assert.match(footerSource, /to: "\/browse"/);
  });

  it("uses typed internal information links", () => {
    assert.match(footerSource, /to: "\/information"[\s\S]*section: "about"/);
    assert.match(footerSource, /section: "how-it-works"/);
    assert.match(footerSource, /section: "faq"/);
    assert.match(footerSource, /section: "terms"/);
    assert.match(footerSource, /section: "privacy"/);
  });

  it("renders exact social destinations with security attributes", () => {
    assert.equal(FOOTER_GITHUB_URL, "https://github.com/kawnae/");
    assert.equal(
      FOOTER_LINKEDIN_URL,
      "https://www.linkedin.com/in/hong-dat-cao/",
    );
    assert.match(constantsSource, /github\.com\/kawnae/);
    assert.match(footerSource, /FOOTER_GITHUB_URL/);
    assert.match(footerSource, /FOOTER_LINKEDIN_URL/);
    assert.match(footerSource, /target="_blank"/);
    assert.match(footerSource, /rel="noopener noreferrer"/);
    assert.match(footerSource, /react-icons\/fa/);
    assert.match(footerSource, /FaGithub/);
    assert.match(footerSource, /FaLinkedin/);
  });

  it("uses the dark-surface logo variant on the footer panel", () => {
    assert.match(footerSource, /surface="dark-surface"/);
    assert.match(footerSource, /BrandWordmark/);
  });
});

describe("abandoned 404 redesign regression", () => {
  it("does not ship cinematic 404 components", () => {
    assert.equal(
      existsSync(join(srcRoot, "components/NotFoundPage.tsx")),
      false,
    );
    assert.equal(
      existsSync(join(srcRoot, "components/NotFoundStreamField.tsx")),
      false,
    );
    assert.equal(existsSync(join(srcRoot, "lib/not-found-page.ts")), false);
  });

  it("keeps the simple root not-found page", () => {
    const root = readSrc("routes/__root.tsx");
    assert.match(root, /function NotFoundComponent/);
    assert.match(root, /Page not found/);
    assert.doesNotMatch(root, /NotFoundPage/);
    assert.doesNotMatch(root, /NotFoundStreamField/);
  });
});

describe("public route footer wiring", () => {
  it("includes the footer on public catalogue surfaces", () => {
    for (const file of [
      "routes/index.tsx",
      "routes/manga.$slug.index.tsx",
      "routes/_authenticated/library.tsx",
    ]) {
      assert.match(readSrc(file), /SiteFooter/);
    }

    for (const file of [
      "routes/browse.tsx",
      "routes/information.tsx",
      "routes/search.tsx",
    ]) {
      assert.match(readSrc(file), /PublicPageShell/);
    }
  });

  it("does not add SiteFooter to excluded surfaces", () => {
    for (const file of [
      "routes/sign-in.tsx",
      "routes/sign-up.tsx",
      "routes/admin.sign-in.tsx",
      "routes/manga.$slug.chapter.$chapterId.tsx",
    ]) {
      assert.doesNotMatch(readSrc(file), /SiteFooter/);
    }
  });
});
