import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  buildLoaderFillClipPath,
  buildPreservedRouteUrl,
  getNextLoaderProgress,
  getRevealTiming,
  PUBLIC_DOCUMENT_LOADER_BRAND_NAME,
  PUBLIC_DOCUMENT_LOADER_FILL_COLOR,
  PUBLIC_DOCUMENT_LOADER_LABEL,
  shouldRenderPublicDocumentLoader,
  shouldShowPublicDocumentLoader,
} from "./public-loader.ts";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

describe("public document loader path gating", () => {
  it("shows the loader only for the exact home pathname", () => {
    assert.equal(shouldShowPublicDocumentLoader("/"), true);
  });

  it("treats home document loads with query or hash as eligible via pathname alone", () => {
    // Browser location may be `/?ref=example` or `/#featured`; gating still
    // receives pathname `/` from the router.
    assert.equal(shouldShowPublicDocumentLoader("/"), true);
    assert.equal(
      buildPreservedRouteUrl("/", "?ref=example", ""),
      "/?ref=example",
    );
    assert.equal(buildPreservedRouteUrl("/", "", "#featured"), "/#featured");
  });

  it("hides the loader for every non-home pathname, including direct document loads", () => {
    for (const path of [
      "/sign-in",
      "/sign-up",
      "/forgot-password",
      "/reset-password",
      "/account",
      "/profile",
      "/library",
      "/settings/security",
      "/manga/blue-lock",
      "/manga/blue-lock/chapter/12",
      "/reader/demo",
      "/chapter/1",
      "/admin",
      "/admin/",
      "/admin/sign-in",
      "/admin/users",
      "/this-route-does-not-exist",
      "/home",
      "",
    ]) {
      assert.equal(shouldShowPublicDocumentLoader(path), false, path);
      assert.equal(
        shouldRenderPublicDocumentLoader(path, true),
        false,
        `render:${path}`,
      );
    }
  });

  it("does not treat nested paths or prefixes as home", () => {
    assert.equal(shouldShowPublicDocumentLoader("/index"), false);
    assert.equal(shouldShowPublicDocumentLoader("//"), false);
    assert.equal(shouldShowPublicDocumentLoader("/?"), false);
  });

  it("keeps home render gated on the visible flag so client navigations stay dark", () => {
    assert.equal(shouldRenderPublicDocumentLoader("/", true), true);
    assert.equal(shouldRenderPublicDocumentLoader("/", false), false);
  });
});

describe("public document loader progress", () => {
  it("begins at progress 0 and advances monotonically", () => {
    let current = 0;

    for (let index = 0; index < 12; index += 1) {
      const next = getNextLoaderProgress(current, 92);
      assert.equal(Number.isInteger(next), true);
      assert.ok(next >= current);
      assert.ok(next <= 92);
      current = next;
    }
  });

  it("reaches 100 once the target completes", () => {
    let current = 92;

    while (current < 100) {
      const next = getNextLoaderProgress(current, 100);
      assert.ok(next > current);
      current = next;
    }

    assert.equal(current, 100);
  });
});

describe("public document loader route preservation", () => {
  it("preserves the full current route without redirecting to home", () => {
    assert.equal(
      buildPreservedRouteUrl(
        "/manga/blue-lock/chapter/12",
        "?tab=discussion",
        "#page-4",
      ),
      "/manga/blue-lock/chapter/12?tab=discussion#page-4",
    );
  });
});

describe("public document loader fill clip path", () => {
  it("starts with no visible green fill at 0%", () => {
    const clip = buildLoaderFillClipPath(0, 0, { reducedMotion: true });
    assert.equal(clip, "polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)");
  });

  it("reveals approximately the lower half at 50%", () => {
    const clip = buildLoaderFillClipPath(50, 0, { reducedMotion: true });
    assert.match(clip, /50\.000%/);
  });

  it("fully covers the word at 100% without wave amplitude", () => {
    const clip = buildLoaderFillClipPath(100, 1.5, { reducedMotion: false });
    assert.match(clip, /0\.000% 0\.000%/);
    assert.match(clip, /100\.000% 0\.000%/);
  });

  it("applies a restrained wave only while filling below 100%", () => {
    const flat = buildLoaderFillClipPath(40, 0, { reducedMotion: true });
    const waved = buildLoaderFillClipPath(40, Math.PI / 2, {
      reducedMotion: false,
      waveAmplitude: 1.6,
    });
    assert.notEqual(flat, waved);
  });
});

describe("loader wordmark glyph mask and lockup polish", () => {
  it("expands the clip container for Story Script descenders and clears clip at 100%", () => {
    const component = readSrc("components/PublicDocumentLoader.tsx");
    const styles = readSrc("styles.css");

    assert.match(styles, /\.nym-loader-word-mask/);
    assert.match(styles, /--nym-loader-word-glyph-pad/);
    assert.match(styles, /\.nym-loader-word-layer/);
    assert.match(component, /nym-loader-word-mask/);
    assert.match(component, /nym-loader-word-layer/);
    assert.match(component, /fillLayerClipPath = fillIsComplete \? "none"/);
    assert.match(component, /clipPath = "none"/);
    assert.match(component, /data-loader-fill-complete=\{fillIsComplete/);
    assert.match(component, /nym-brand-wordmark--lockup/);
    assert.doesNotMatch(
      component,
      /data-loader-logo=""[\s\S]*?size=\{36\}|BrandLogo size=\{36\}/,
    );
    assert.match(component, /width: "clamp\(1\.85rem, 5\.2vw, 2\.65rem\)"/);
  });

  it("applies shared lockup optical nudge and enlarges only the public header logo", () => {
    const brand = readSrc("components/BrandWordmark.tsx");
    const header = readSrc("components/SiteHeader.tsx");
    const styles = readSrc("styles.css");
    const loader = readSrc("components/PublicDocumentLoader.tsx");
    const aside = readSrc("components/AuthDecorativeAside.tsx");
    const home = readSrc("routes/index.tsx");

    assert.match(brand, /lockup/);
    assert.match(brand, /nym-brand-wordmark--lockup/);
    assert.match(styles, /\.nym-brand-wordmark--lockup/);
    assert.match(styles, /--nym-brand-wordmark-lockup-nudge-y:\s*-3px/);
    assert.match(header, /BrandLogo size=\{36\}/);
    assert.match(header, /lockup/);
    assert.doesNotMatch(aside, /lockup/);
    assert.match(loader, /nym-brand-wordmark--lockup/);
    assert.doesNotMatch(home, /lockup/);
    assert.match(
      loader,
      /\/brand\/nym-logo-light\.svg[\s\S]*?clamp\(1\.85rem, 5\.2vw, 2\.65rem\)/,
    );
  });
});

describe("public document loader reveal timing", () => {
  it("does not retain a post-completion glow or 500ms hold", () => {
    const helper = readSrc("lib/public-loader.ts");
    const component = readSrc("components/PublicDocumentLoader.tsx");
    const styles = readSrc("styles.css");

    assert.doesNotMatch(helper, /COMPLETE_HOLD_MS|GLOW_MS|getGlowDurationMs/);
    assert.doesNotMatch(helper, /"glowing"|"holding"/);
    assert.doesNotMatch(component, /glowing|holding|nym-loader-word-glow/);
    assert.doesNotMatch(component, /text-shadow/);
    assert.doesNotMatch(component, /COMPLETE_HOLD_MS/);
    assert.doesNotMatch(styles, /nym-loader-word-glow/);
    assert.match(component, /revealKickoffTimer = window\.setTimeout/);
    assert.match(component, /beginReveal\(\)/);
    assert.match(component, /phase: "revealing"/);
    assert.match(component, /"loading"/);
    assert.match(helper, /"loading" \| "revealing" \| "hidden"/);
  });

  it("staggers left, centre, then right with upward panel travel", () => {
    const timing = getRevealTiming(false);
    assert.equal(timing.durationMs, 650);
    assert.equal(timing.staggerMs, 120);
    assert.equal(timing.totalMs, 650 + 120 * 2);
    assert.match(timing.easing, /cubic-bezier/);
  });

  it("shortens reveal motion under reduced motion without dropping panels", () => {
    const timing = getRevealTiming(true);
    assert.ok(timing.durationMs < 650);
    assert.ok(timing.staggerMs < 120);
    assert.ok(timing.totalMs > timing.durationMs);
  });
});

describe("public document loader overlay mount", () => {
  it("unmounts the overlay once the loader is hidden or the path is not home", () => {
    assert.equal(shouldRenderPublicDocumentLoader("/", true), true);
    assert.equal(shouldRenderPublicDocumentLoader("/", false), false);
    assert.equal(shouldRenderPublicDocumentLoader("/admin", true), false);
    assert.equal(shouldRenderPublicDocumentLoader("/sign-in", true), false);
    assert.equal(shouldRenderPublicDocumentLoader("/sign-up", true), false);
  });

  it("does not restart from BFCache restoration or client-side home returns", () => {
    const component = readSrc("components/PublicDocumentLoader.tsx");

    assert.doesNotMatch(component, /pageshow/);
    assert.doesNotMatch(component, /event\.persisted/);
    assert.doesNotMatch(component, /restartLoader/);
    assert.doesNotMatch(component, /PageTransitionEvent/);
    // Initial visibility comes only from the home pathname seed — never flipped
    // back to visible after the first document cycle ends.
    assert.match(component, /getInitialLoaderState/);
    assert.doesNotMatch(
      component,
      /visible:\s*true[\s\S]*runId:\s*current\.runId \+ 1/,
    );
  });

  it("implements lockup fill, visible percentage, and three-column reveal", () => {
    const component = readSrc("components/PublicDocumentLoader.tsx");
    const root = readSrc("routes/__root.tsx");
    const styles = readSrc("styles.css");

    assert.match(root, /PublicDocumentLoader/);
    assert.match(root, /family=Story\+Script/);
    assert.match(root, /text=NotYourManga/);
    assert.match(component, /role="progressbar"/);
    assert.match(component, /aria-valuemin=\{0\}/);
    assert.match(component, /aria-valuemax=\{100\}/);
    assert.match(component, /aria-valuenow=\{progress\}/);
    assert.match(component, /PUBLIC_DOCUMENT_LOADER_LABEL/);
    assert.match(component, /\/brand\/nym-logo-light\.svg/);
    assert.match(component, /PUBLIC_DOCUMENT_LOADER_BRAND_NAME/);
    assert.match(component, /data-loader-panel=\{panel\}/);
    assert.match(component, /\["left", "center", "right"\]/);
    assert.match(component, /translate3d\(0, -100%, 0\)/);
    assert.doesNotMatch(component, /pageshow/);
    assert.doesNotMatch(component, /event\.persisted/);
    assert.doesNotMatch(component, /restartLoader/);
    assert.match(component, /"loading"/);
    assert.match(component, /phase: "revealing"/);
    assert.match(component, /PUBLIC_DOCUMENT_LOADER_FAILSAFE_MS/);
    assert.match(component, /sr-only/);
    assert.match(component, /aria-hidden="true"/);
    assert.match(component, /data-loader-word-base/);
    assert.match(component, /data-loader-word-fill/);
    assert.match(component, /data-loader-percent/);
    assert.match(component, /\{progress\}%/);
    assert.match(component, /tabular-nums/);
    assert.match(component, /#000000/);
    assert.match(component, /nym-brand-wordmark/);
    assert.match(component, /font-brand/);
    assert.match(component, /buildLoaderFillClipPath/);
    assert.match(component, /var\(--loader-brand\)/);

    assert.doesNotMatch(component, /nym-loader-word-glow/);
    assert.doesNotMatch(component, /phase: "glowing"/);
    assert.doesNotMatch(component, /phase: "holding"/);
    assert.doesNotMatch(component, /h-px w-full bg-black/);
    assert.doesNotMatch(component, /bg-accent/);
    assert.doesNotMatch(component, /transition-opacity/);

    assert.match(styles, /--loader-brand:\s*#2f9e7f/i);
    assert.match(styles, /--font-brand:\s*"Story Script"/);
    assert.match(styles, /\.nym-brand-wordmark/);
    assert.equal(PUBLIC_DOCUMENT_LOADER_FILL_COLOR.toLowerCase(), "#2f9e7f");
    assert.equal(PUBLIC_DOCUMENT_LOADER_LABEL, "Loading NotYourManga");
    assert.equal(PUBLIC_DOCUMENT_LOADER_BRAND_NAME, "NotYourManga");
  });

  it("keeps decorative duplicate brand text and percentage hidden from a11y APIs", () => {
    const component = readSrc("components/PublicDocumentLoader.tsx");
    assert.match(
      component,
      /className="sr-only"[\s\S]*?PUBLIC_DOCUMENT_LOADER_BRAND_NAME/,
    );
    assert.match(component, /aria-hidden="true"[\s\S]*?data-loader-word-base/);
    assert.match(component, /aria-hidden="true"[\s\S]*?data-loader-word-fill/);
    assert.match(component, /aria-hidden="true"[\s\S]*?data-loader-percent/);
  });
});

describe("shared brand wordmark typography", () => {
  it("applies Story Script only through the shared brand wordmark surface", () => {
    const brand = readSrc("components/BrandWordmark.tsx");
    const header = readSrc("components/SiteHeader.tsx");
    const aside = readSrc("components/AuthDecorativeAside.tsx");
    const adminShell = readSrc("components/admin/AdminShell.tsx");
    const adminSignIn = readSrc("routes/admin.sign-in.tsx");
    const home = readSrc("routes/index.tsx");
    const styles = readSrc("styles.css");

    assert.match(brand, /nym-brand-wordmark/);
    assert.match(brand, /font-brand/);
    assert.match(brand, /NotYourManga/);
    assert.match(header, /BrandWordmark/);
    assert.match(aside, /BrandWordmark/);
    assert.match(adminShell, /BrandWordmark/);
    assert.match(adminSignIn, /BrandWordmark/);
    assert.match(home, /BrandWordmark/);
    assert.match(styles, /--font-brand:\s*"Story Script"/);
    assert.match(styles, /\.nym-brand-wordmark/);
  });
});
