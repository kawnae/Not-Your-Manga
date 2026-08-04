import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  THEME_STORAGE_KEY,
  applyTheme,
  getDocumentTheme,
  getSystemTheme,
  isTheme,
  readStoredTheme,
  resolveTheme,
  setThemePreference,
  supportsThemeViewTransition,
  syncThemeColorMeta,
} from "./theme.ts";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const publicRoot = join(srcRoot, "..", "public");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

function readPublic(relativePath: string): string {
  return readFileSync(join(publicRoot, relativePath), "utf8");
}

type FakeStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function installBrowserMocks(options: {
  stored?: string | null;
  storageThrows?: boolean;
  systemDark?: boolean;
  matchMediaThrows?: boolean;
  darkClass?: boolean;
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  startViewTransition?: boolean;
  reducedMotion?: boolean;
}) {
  const store = new Map<string, string>();
  if (typeof options.stored === "string") {
    store.set(THEME_STORAGE_KEY, options.stored);
  }

  const localStorage: FakeStorage = {
    getItem(key) {
      if (options.storageThrows) {
        throw new Error("storage blocked");
      }
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key, value) {
      if (options.storageThrows) {
        throw new Error("storage blocked");
      }
      store.set(key, value);
    },
    removeItem(key) {
      store.delete(key);
    },
  };

  const classList = new Set<string>();
  if (options.darkClass) classList.add("dark");

  const root = {
    classList: {
      contains: (token: string) => classList.has(token),
      add: (token: string) => {
        classList.add(token);
      },
      remove: (token: string) => {
        classList.delete(token);
      },
      toggle: (token: string, force?: boolean) => {
        const shouldHave = force ?? !classList.has(token);
        if (shouldHave) classList.add(token);
        else classList.delete(token);
        return shouldHave;
      },
    },
    style: { colorScheme: "" as string },
  };

  const themeColorMeta = {
    getAttribute: (name: string) =>
      name === "content" ? (themeColorMeta.content ?? null) : null,
    setAttribute: (name: string, value: string) => {
      if (name === "content") themeColorMeta.content = value;
      if (name === "name") themeColorMeta.name = value;
    },
    content: "" as string,
    name: "theme-color",
  };

  const headChildren: unknown[] = [];
  const head = {
    appendChild: (node: unknown) => {
      headChildren.push(node);
      return node;
    },
  };

  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousLocalStorage = (globalThis as { localStorage?: FakeStorage })
    .localStorage;
  const previousNavigator = (globalThis as { navigator?: Navigator }).navigator;

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: {
      localStorage,
      matchMedia: (query: string) => {
        if (options.matchMediaThrows) {
          throw new Error("matchMedia blocked");
        }
        if (query.includes("prefers-reduced-motion")) {
          return { matches: Boolean(options.reducedMotion) };
        }
        return {
          matches:
            query.includes("prefers-color-scheme: dark") &&
            Boolean(options.systemDark),
        };
      },
      navigator: {
        userAgent: options.userAgent ?? "Mozilla/5.0 Chrome/120.0.0.0",
        platform: options.platform ?? "MacIntel",
        maxTouchPoints: options.maxTouchPoints ?? 0,
      },
    },
  });

  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    writable: true,
    value: {
      userAgent: options.userAgent ?? "Mozilla/5.0 Chrome/120.0.0.0",
      platform: options.platform ?? "MacIntel",
      maxTouchPoints: options.maxTouchPoints ?? 0,
    },
  });

  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: {
      documentElement: root,
      head,
      querySelector: (selector: string) => {
        if (selector === 'meta[name="theme-color"]:not([media])') {
          return headChildren.includes(themeColorMeta) ? themeColorMeta : null;
        }
        return null;
      },
      createElement: (tag: string) => {
        if (tag === "meta") return themeColorMeta;
        throw new Error(`unexpected createElement(${tag})`);
      },
      startViewTransition: options.startViewTransition
        ? () => ({
            ready: Promise.resolve(),
            finished: Promise.resolve(),
          })
        : undefined,
    },
  });

  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: localStorage,
  });

  return {
    root,
    store,
    themeColorMeta,
    restore() {
      if (previousWindow === undefined) {
        Reflect.deleteProperty(globalThis, "window");
      } else {
        Object.defineProperty(globalThis, "window", {
          configurable: true,
          writable: true,
          value: previousWindow,
        });
      }

      if (previousDocument === undefined) {
        Reflect.deleteProperty(globalThis, "document");
      } else {
        Object.defineProperty(globalThis, "document", {
          configurable: true,
          writable: true,
          value: previousDocument,
        });
      }

      if (previousLocalStorage === undefined) {
        Reflect.deleteProperty(globalThis, "localStorage");
      } else {
        Object.defineProperty(globalThis, "localStorage", {
          configurable: true,
          writable: true,
          value: previousLocalStorage,
        });
      }

      if (previousNavigator === undefined) {
        Reflect.deleteProperty(globalThis, "navigator");
      } else {
        Object.defineProperty(globalThis, "navigator", {
          configurable: true,
          writable: true,
          value: previousNavigator,
        });
      }
    },
  };
}

describe("theme helpers", () => {
  const restorers: Array<() => void> = [];

  afterEach(() => {
    while (restorers.length > 0) {
      restorers.pop()?.();
    }
  });

  it("validates theme values", () => {
    assert.equal(isTheme("light"), true);
    assert.equal(isTheme("dark"), true);
    assert.equal(isTheme("auto"), false);
    assert.equal(isTheme(null), false);
  });

  it("resolves stored dark and light preferences", () => {
    const dark = installBrowserMocks({ stored: "dark", systemDark: false });
    restorers.push(dark.restore);
    assert.equal(readStoredTheme(), "dark");
    assert.equal(resolveTheme(), "dark");
    dark.restore();

    const light = installBrowserMocks({ stored: "light", systemDark: true });
    restorers.push(light.restore);
    assert.equal(readStoredTheme(), "light");
    assert.equal(resolveTheme(), "light");
  });

  it("falls back to system preference for missing or invalid storage", () => {
    const missingDark = installBrowserMocks({
      stored: null,
      systemDark: true,
    });
    restorers.push(missingDark.restore);
    assert.equal(readStoredTheme(), null);
    assert.equal(resolveTheme(), "dark");
    missingDark.restore();

    const invalidLight = installBrowserMocks({
      stored: "purple",
      systemDark: false,
    });
    restorers.push(invalidLight.restore);
    assert.equal(readStoredTheme(), null);
    assert.equal(getSystemTheme(), "light");
    assert.equal(resolveTheme(), "light");
  });

  it("falls back safely when storage throws", () => {
    const env = installBrowserMocks({
      storageThrows: true,
      systemDark: true,
    });
    restorers.push(env.restore);
    assert.equal(readStoredTheme(), null);
    assert.equal(resolveTheme(), "dark");
  });

  it("falls back to light when matchMedia is unavailable", () => {
    const env = installBrowserMocks({
      stored: null,
      matchMediaThrows: true,
    });
    restorers.push(env.restore);
    assert.equal(getSystemTheme(), "light");
    assert.equal(resolveTheme(), "light");
  });

  it("applies dark and light to the document root and color-scheme", () => {
    const env = installBrowserMocks({ stored: null, systemDark: false });
    restorers.push(env.restore);

    applyTheme("dark");
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.classList.contains("dark"), true);
    assert.equal(env.root.style.colorScheme, "dark");

    applyTheme("light");
    assert.equal(getDocumentTheme(), "light");
    assert.equal(env.root.classList.contains("dark"), false);
    assert.equal(env.root.style.colorScheme, "light");
  });

  it("persists the selected theme through the toggle helper", () => {
    const env = installBrowserMocks({ stored: "light" });
    restorers.push(env.restore);

    setThemePreference("dark");
    assert.equal(env.store.get(THEME_STORAGE_KEY), "dark");
    assert.equal(getDocumentTheme(), "dark");
  });

  it("syncs theme-color meta to the applied site theme", () => {
    const env = installBrowserMocks({ stored: "light" });
    restorers.push(env.restore);

    applyTheme("dark");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_DARK);

    syncThemeColorMeta("light");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_LIGHT);
  });

  it("can defer browser chrome updates while applying the document theme class", () => {
    const env = installBrowserMocks({ stored: "light" });
    restorers.push(env.restore);

    applyTheme("dark", { syncBrowserChrome: false });
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.style.colorScheme, "");
    assert.equal(env.themeColorMeta.content, "");

    applyTheme("dark");
    assert.equal(env.root.style.colorScheme, "dark");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_DARK);
  });

  it("uses circular View Transitions on desktop, phones, and tablets", () => {
    const devices = [
      {
        label: "desktop",
        userAgent: "Mozilla/5.0 Chrome/120.0.0.0",
        platform: "MacIntel",
        maxTouchPoints: 0,
      },
      {
        label: "iPhone",
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
        platform: "iPhone",
        maxTouchPoints: 5,
      },
      {
        label: "iPad",
        userAgent:
          "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
        platform: "iPad",
        maxTouchPoints: 5,
      },
      {
        label: "Android phone",
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        platform: "Linux armv8l",
        maxTouchPoints: 5,
      },
      {
        label: "Android tablet",
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        platform: "Linux armv8l",
        maxTouchPoints: 5,
      },
    ] as const;

    for (const device of devices) {
      const env = installBrowserMocks({
        startViewTransition: true,
        userAgent: device.userAgent,
        platform: device.platform,
        maxTouchPoints: device.maxTouchPoints,
      });
      restorers.push(env.restore);
      assert.equal(
        supportsThemeViewTransition(),
        true,
        `${device.label} should use circular View Transitions when available`,
      );
      env.restore();
    }

    const reduced = installBrowserMocks({
      startViewTransition: true,
      reducedMotion: true,
    });
    restorers.push(reduced.restore);
    assert.equal(supportsThemeViewTransition(), false);
  });

  it("source contract always runs the circular path with no fade branch", () => {
    const theme = readSrc("lib/theme.ts");
    assert.match(theme, /THEME_VT_CIRCULAR_CLASS/);
    assert.match(theme, /runCircularViewTransition/);
    assert.match(theme, /runCircularOverlayFallback/);
    assert.match(theme, /themeTransitionInFlight/);
    assert.doesNotMatch(theme, /THEME_FADE_MEDIA/);
    assert.doesNotMatch(theme, /THEME_FADE_MS/);
    assert.doesNotMatch(theme, /THEME_VT_FADE_CLASS/);
    assert.doesNotMatch(theme, /runFadeViewTransition/);
    assert.doesNotMatch(theme, /prefersCircularThemeTransition/);
    assert.doesNotMatch(theme, /theme-vt-fade/);
  });
});

describe("theme bootstrap shell contracts", () => {
  it("keeps the bootstrap storage key identical to the React helper", () => {
    const bootstrap = readPublic("theme-bootstrap.js");
    const theme = readSrc("lib/theme.ts");
    const toggle = readSrc("components/ThemeToggle.tsx");

    assert.match(bootstrap, /var STORAGE_KEY = "notyourmanga-theme"/);
    assert.match(theme, /THEME_STORAGE_KEY = "notyourmanga-theme"/);
    assert.equal(THEME_STORAGE_KEY, "notyourmanga-theme");
    assert.match(bootstrap, /#1D1D1D/);
    assert.match(bootstrap, /#FFFDFA/);
    assert.match(theme, /THEME_COLOR_DARK = "#1D1D1D"/);
    assert.match(theme, /THEME_COLOR_LIGHT = "#FFFDFA"/);
    assert.match(toggle, /from "@\/lib\/theme"/);
    assert.doesNotMatch(toggle, /localStorage\.getItem/);
  });

  it("loads the bootstrap synchronously before HeadContent without defer or async", () => {
    const root = readSrc("routes/__root.tsx");
    const bootstrapIndex = root.indexOf('src="/theme-bootstrap.js"');
    const headContentIndex = root.indexOf("<HeadContent");

    assert.ok(bootstrapIndex > 0);
    assert.ok(headContentIndex > bootstrapIndex);
    assert.match(root, /suppressHydrationWarning/);
    assert.match(root, /nonce=\{nonce\}/);
    assert.doesNotMatch(root, /theme-bootstrap\.js"[^>]*\bdefer\b/);
    assert.doesNotMatch(root, /theme-bootstrap\.js"[^>]*\basync\b/);
    assert.doesNotMatch(root, /type=["']module["']/);
  });

  it("applies html and body theme backgrounds and color-scheme tokens", () => {
    const styles = readSrc("styles.css");
    assert.match(
      styles,
      /html\s*\{[\s\S]*background-color:\s*var\(--color-background\)/,
    );
    assert.match(styles, /html\.dark\s*\{[\s\S]*color-scheme:\s*dark/);
    assert.match(
      styles,
      /body\s*\{[\s\S]*background-color:\s*var\(--color-background\)/,
    );
    assert.match(styles, /@keyframes theme-vt-circle-expand/);
    assert.match(styles, /html\.theme-vt-circular/);
    assert.match(styles, /\.theme-vt-overlay/);
    assert.match(
      styles,
      /html\.theme-vt-circular::view-transition-group\(root\)/,
    );
    assert.match(
      styles,
      /html\.theme-vt-circular::view-transition-image-pair\(root\)/,
    );
    assert.match(
      styles,
      /html\.theme-vt-circular::view-transition-old\(root\),\s*\n\s*html\.theme-vt-circular::view-transition-new\(root\)\s*\{[\s\S]*?opacity:\s*1\s*!important/,
    );
    assert.match(
      styles,
      /html\.theme-vt-circular::view-transition-new\(root\)\s*\{[\s\S]*?animation:\s*theme-vt-circle-expand/,
    );
    assert.match(
      styles,
      /@keyframes theme-vt-circle-expand\s*\{[\s\S]*?-webkit-clip-path:[\s\S]*?clip-path:/,
    );
    assert.doesNotMatch(styles, /theme-vt-fade/);
    assert.doesNotMatch(styles, /theme-vt-fade-in/);
    assert.doesNotMatch(styles, /theme-vt-fade-out/);
    assert.doesNotMatch(styles, /--theme-vt-fade-duration/);

    const circleKeyframes = styles.match(
      /@keyframes theme-vt-circle-expand\s*\{[\s\S]*?\n {2}\}/,
    );
    assert.ok(circleKeyframes, "circular expand keyframes must exist");
    assert.doesNotMatch(circleKeyframes[0], /opacity/);
    assert.doesNotMatch(
      styles,
      /html\.theme-vt-(?:circular|fade)[\s\S]{0,400}animation:[^;]*fade/,
    );
  });

  it("is permitted by production CSP as a same-origin classic script with nonce", () => {
    const csp = readSrc("lib/security/csp.server.ts");
    const root = readSrc("routes/__root.tsx");

    assert.match(csp, /"'self'"/);
    assert.match(csp, /'strict-dynamic'/);
    assert.match(root, /getSsrNonceForRouter|csp-nonce/);
    assert.match(root, /theme-bootstrap\.js/);
  });

  it("does not rely on ThemeToggle useEffect for the only initial theme application", () => {
    const toggle = readSrc("components/ThemeToggle.tsx");
    const root = readSrc("routes/__root.tsx");

    assert.match(root, /theme-bootstrap\.js/);
    assert.match(toggle, /getDocumentTheme/);
    assert.doesNotMatch(toggle, /resolveTheme/);
    assert.doesNotMatch(toggle, /document\.documentElement\.classList\.toggle/);
  });
});

describe("NotYourManga colour system tokens", () => {
  const styles = readSrc("styles.css");
  const lightLogo = readPublic("brand/nym-logo-light.svg");
  const darkLogo = readPublic("brand/nym-logo-dark.svg");

  it("uses the canonical brand primary in both themes", () => {
    assert.match(styles, /--nym-primary:\s*#2f9e7f/i);
    assert.match(styles, /--primary:\s*var\(--nym-primary\)/);
    assert.match(styles, /--primary-foreground:\s*var\(--nym-deepest\)/);
    assert.match(lightLogo, /fill="#2F9E7F"/);
    assert.match(darkLogo, /fill="#2F9E7F"/);
  });

  it("maps light semantic surfaces to the new light palette", () => {
    assert.match(styles, /--nym-light-background:\s*#fffdfa/i);
    assert.match(styles, /--nym-light-surface:\s*#c5d1cc/i);
    assert.match(styles, /--nym-deepest:\s*#010504/i);
    assert.match(
      styles,
      /:root\s*\{[\s\S]*--background:\s*var\(--nym-light-background\)/,
    );
    assert.match(
      styles,
      /:root\s*\{[\s\S]*--foreground:\s*var\(--nym-deepest\)/,
    );
  });

  it("maps dark semantic surfaces to the new dark palette", () => {
    assert.match(styles, /--nym-dark-background:\s*#1d1d1d/i);
    assert.match(styles, /--nym-dark-surface:\s*#172d27/i);
    assert.match(styles, /--nym-dark-text:\s*#c1cdc8/i);
    assert.match(
      styles,
      /\.dark\s*\{[\s\S]*--background:\s*var\(--nym-dark-background\)/,
    );
    assert.match(
      styles,
      /\.dark\s*\{[\s\S]*--foreground:\s*var\(--nym-dark-text\)/,
    );
  });

  it("does not keep the previous five-colour palette as active anchors", () => {
    assert.doesNotMatch(styles, /--nym-text:\s*#f2f8f5/i);
    assert.doesNotMatch(styles, /--nym-background:\s*#030705/i);
    assert.doesNotMatch(styles, /--nym-primary:\s*#48ad79/i);
    assert.doesNotMatch(styles, /--nym-secondary:\s*#29704b/i);
    assert.doesNotMatch(styles, /--nym-accent:\s*#2d955f/i);
    assert.doesNotMatch(styles, /#f4faf8/i);
    assert.doesNotMatch(lightLogo, /#48AD79/i);
    assert.doesNotMatch(darkLogo, /#48AD79/i);
  });
});

describe("NotYourManga typography tokens", () => {
  const styles = readSrc("styles.css");
  const root = readSrc("routes/__root.tsx");

  it("self-hosts Bebas Neue and Nunito without Google Fonts stylesheets", () => {
    assert.match(styles, /@import "@fontsource\/bebas-neue\/latin-400\.css"/);
    assert.match(styles, /@import "@fontsource\/nunito\/latin-400\.css"/);
    assert.match(styles, /@import "@fontsource\/nunito\/latin-700\.css"/);
    assert.doesNotMatch(root, /fonts\.googleapis\.com/);
    assert.doesNotMatch(root, /fonts\.gstatic\.com/);
    assert.doesNotMatch(styles, /family=Inter/);
    assert.doesNotMatch(styles, /Source Sans/);
  });

  it("assigns Nunito as the default interface stack and Bebas Neue for display", () => {
    assert.match(
      styles,
      /--font-sans:\s*"Nunito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI"/,
    );
    assert.match(
      styles,
      /--font-display:\s*"Bebas Neue", "Arial Narrow", sans-serif/,
    );
    assert.match(
      styles,
      /--font-meta:\s*"Nunito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI"/,
    );
    assert.match(styles, /html\s*\{[\s\S]*font-family:\s*var\(--font-sans\)/);
    assert.match(
      styles,
      /h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6\s*\{[\s\S]*font-family:\s*var\(--font-sans\)/,
    );
  });
});
