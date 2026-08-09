import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  THEME_FADE_CLASS,
  THEME_FADE_MS,
  THEME_STORAGE_KEY,
  THEME_STORAGE_KEY_LEGACY,
  applyTheme,
  getDocumentTheme,
  getSystemTheme,
  isTheme,
  isThemePreference,
  readStoredTheme,
  readThemePreference,
  resolveTheme,
  setThemePreference,
  setThemePreferenceWithTransition,
  subscribeToSystemThemeChanges,
  syncThemeColorMeta,
} from "./theme.ts";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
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
    offsetWidth: 1280,
    dataset: {} as Record<string, string>,
    classList: {
      contains: (token: string) => classList.has(token),
      add: (...tokens: string[]) => {
        for (const token of tokens) classList.add(token);
      },
      remove: (...tokens: string[]) => {
        for (const token of tokens) classList.delete(token);
      },
      toggle: (token: string, force?: boolean) => {
        const shouldHave = force ?? !classList.has(token);
        if (shouldHave) classList.add(token);
        else classList.delete(token);
        return shouldHave;
      },
    },
    style: {
      colorScheme: "" as string,
    },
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
  const previousSetTimeout = globalThis.setTimeout;
  const previousClearTimeout = globalThis.clearTimeout;
  const previousSetInterval = globalThis.setInterval;
  const previousClearInterval = globalThis.clearInterval;

  let nextTimeoutId = 1;
  const pendingTimeouts = new Map<number, () => void>();
  const pendingIntervals = new Map<number, () => void>();
  const colorSchemeListeners = new Set<() => void>();
  let systemDark = Boolean(options.systemDark);

  Object.defineProperty(globalThis, "setTimeout", {
    configurable: true,
    writable: true,
    value: ((handler: TimerHandler) => {
      const id = nextTimeoutId++;
      if (typeof handler === "function") {
        pendingTimeouts.set(id, () => {
          (handler as () => void)();
        });
      }
      return id;
    }) as typeof setTimeout,
  });

  Object.defineProperty(globalThis, "clearTimeout", {
    configurable: true,
    writable: true,
    value: ((id?: number) => {
      if (typeof id === "number") pendingTimeouts.delete(id);
    }) as typeof clearTimeout,
  });

  Object.defineProperty(globalThis, "setInterval", {
    configurable: true,
    writable: true,
    value: ((handler: TimerHandler) => {
      const id = nextTimeoutId++;
      if (typeof handler === "function") {
        pendingIntervals.set(id, handler as () => void);
      }
      return id;
    }) as typeof setInterval,
  });

  Object.defineProperty(globalThis, "clearInterval", {
    configurable: true,
    writable: true,
    value: ((id?: number) => {
      if (typeof id === "number") pendingIntervals.delete(id);
    }) as typeof clearInterval,
  });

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
          return {
            matches: Boolean(options.reducedMotion),
            addEventListener: () => undefined,
            removeEventListener: () => undefined,
          };
        }
        return {
          get matches() {
            return query.includes("prefers-color-scheme: dark") && systemDark;
          },
          addEventListener: (_event: string, listener: () => void) => {
            colorSchemeListeners.add(listener);
          },
          removeEventListener: (_event: string, listener: () => void) => {
            colorSchemeListeners.delete(listener);
          },
        };
      },
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      setInterval: globalThis.setInterval,
      clearInterval: globalThis.clearInterval,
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
    pendingTimeouts,
    setSystemDark(next: boolean, notify = true) {
      systemDark = next;
      if (notify) {
        for (const listener of colorSchemeListeners) listener();
      }
    },
    flushIntervals() {
      for (const run of pendingIntervals.values()) run();
    },
    flushTimeouts() {
      const pending = [...pendingTimeouts.entries()];
      pendingTimeouts.clear();
      for (const [, run] of pending) run();
    },
    restore() {
      this.flushTimeouts();
      pendingIntervals.clear();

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

      Object.defineProperty(globalThis, "setTimeout", {
        configurable: true,
        writable: true,
        value: previousSetTimeout,
      });
      Object.defineProperty(globalThis, "clearTimeout", {
        configurable: true,
        writable: true,
        value: previousClearTimeout,
      });
      Object.defineProperty(globalThis, "setInterval", {
        configurable: true,
        writable: true,
        value: previousSetInterval,
      });
      Object.defineProperty(globalThis, "clearInterval", {
        configurable: true,
        writable: true,
        value: previousClearInterval,
      });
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
    assert.equal(isThemePreference("system"), true);
    assert.equal(isThemePreference("auto"), false);
  });

  it("resolves stored dark and light preferences", () => {
    const dark = installBrowserMocks({ stored: "dark", systemDark: false });
    restorers.push(() => dark.restore());
    assert.equal(readStoredTheme(), "dark");
    assert.equal(resolveTheme(), "dark");
    dark.restore();

    const light = installBrowserMocks({ stored: "light", systemDark: true });
    restorers.push(() => light.restore());
    assert.equal(readStoredTheme(), "light");
    assert.equal(resolveTheme(), "light");
  });

  it("falls back to system preference for missing or invalid storage", () => {
    const missingDark = installBrowserMocks({
      stored: null,
      systemDark: true,
    });
    restorers.push(() => missingDark.restore());
    assert.equal(readStoredTheme(), null);
    assert.equal(readThemePreference(), "system");
    assert.equal(resolveTheme(), "dark");
    missingDark.restore();

    const invalidLight = installBrowserMocks({
      stored: "purple",
      systemDark: false,
    });
    restorers.push(() => invalidLight.restore());
    assert.equal(readStoredTheme(), null);
    assert.equal(getSystemTheme(), "light");
    assert.equal(resolveTheme(), "light");
  });

  it("falls back safely when storage throws", () => {
    const env = installBrowserMocks({
      storageThrows: true,
      systemDark: true,
    });
    restorers.push(() => env.restore());
    assert.equal(readStoredTheme(), null);
    assert.equal(resolveTheme(), "dark");
  });

  it("falls back to light when matchMedia is unavailable", () => {
    const env = installBrowserMocks({
      stored: null,
      matchMediaThrows: true,
    });
    restorers.push(() => env.restore());
    assert.equal(getSystemTheme(), "light");
    assert.equal(resolveTheme(), "light");
  });

  it("applies dark and light to the document root and color-scheme", () => {
    const env = installBrowserMocks({ stored: null, systemDark: false });
    restorers.push(() => env.restore());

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
    restorers.push(() => env.restore());

    setThemePreference("dark");
    assert.equal(env.store.get(THEME_STORAGE_KEY), "dark");
    assert.equal(getDocumentTheme(), "dark");
  });

  it("clears the stored override when system mode is selected", () => {
    const env = installBrowserMocks({ stored: "light", systemDark: false });
    restorers.push(() => env.restore());

    setThemePreference("system");
    assert.equal(env.store.has(THEME_STORAGE_KEY), false);
    assert.equal(readThemePreference(), "system");
    assert.equal(getDocumentTheme(), "light");
  });

  it("follows live device colour-scheme changes while system mode is active", () => {
    const env = installBrowserMocks({ stored: null, systemDark: false });
    restorers.push(() => env.restore());

    setThemePreference("system");
    const stop = subscribeToSystemThemeChanges();
    restorers.push(stop);

    assert.equal(getDocumentTheme(), "light");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_LIGHT);

    env.setSystemDark(true);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_DARK);
    assert.equal(env.root.dataset.themePreference, "system");
    assert.equal(env.root.style.colorScheme, "dark");

    env.setSystemDark(false);
    env.flushTimeouts();
    assert.equal(getDocumentTheme(), "light");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_LIGHT);
    assert.equal(env.root.style.colorScheme, "light");
  });

  it("ignores device colour-scheme changes while an explicit theme is selected", () => {
    const env = installBrowserMocks({ stored: "light", systemDark: false });
    restorers.push(() => env.restore());

    setThemePreference("light");
    const stop = subscribeToSystemThemeChanges();
    restorers.push(stop);

    env.setSystemDark(true);
    assert.equal(getDocumentTheme(), "light");
    assert.equal(env.store.get(THEME_STORAGE_KEY), "light");
  });

  it("syncs theme-color meta to the applied site theme", () => {
    const env = installBrowserMocks({ stored: "light" });
    restorers.push(() => env.restore());

    applyTheme("dark");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_DARK);

    syncThemeColorMeta("light");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_LIGHT);
  });

  it("adds a temporary fade class and applies the theme immediately", () => {
    const env = installBrowserMocks({ stored: "light" });
    restorers.push(() => env.restore());

    setThemePreferenceWithTransition("dark");

    assert.equal(env.root.classList.contains(THEME_FADE_CLASS), true);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.style.colorScheme, "dark");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_DARK);
    assert.equal(env.store.get(THEME_STORAGE_KEY), "dark");
    assert.equal(env.pendingTimeouts.size, 1);
  });

  it("removes the fade class after approximately 200 ms", () => {
    const env = installBrowserMocks({ stored: "light" });
    restorers.push(() => env.restore());

    setThemePreferenceWithTransition("dark");
    assert.equal(env.root.classList.contains(THEME_FADE_CLASS), true);

    env.flushTimeouts();

    assert.equal(env.root.classList.contains(THEME_FADE_CLASS), false);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.pendingTimeouts.size, 0);
  });

  it("restarts the cleanup timer on rapid toggles and keeps the latest theme", () => {
    const env = installBrowserMocks({ stored: "light" });
    restorers.push(() => env.restore());

    setThemePreferenceWithTransition("dark");
    assert.equal(env.pendingTimeouts.size, 1);
    const firstTimerId = [...env.pendingTimeouts.keys()][0];

    setThemePreferenceWithTransition("light");
    assert.equal(getDocumentTheme(), "light");
    assert.equal(env.store.get(THEME_STORAGE_KEY), "light");
    assert.equal(env.root.classList.contains(THEME_FADE_CLASS), true);
    assert.equal(env.pendingTimeouts.size, 1);
    assert.equal(env.pendingTimeouts.has(firstTimerId!), false);

    env.flushTimeouts();
    assert.equal(env.root.classList.contains(THEME_FADE_CLASS), false);
    assert.equal(getDocumentTheme(), "light");
  });

  it("skips the fade class for reduced-motion users", () => {
    const env = installBrowserMocks({
      stored: "light",
      reducedMotion: true,
    });
    restorers.push(() => env.restore());

    setThemePreferenceWithTransition("dark");

    assert.equal(env.root.classList.contains(THEME_FADE_CLASS), false);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.style.colorScheme, "dark");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_DARK);
    assert.equal(env.pendingTimeouts.size, 0);
  });

  it("does nothing when toggling to the already-active theme", () => {
    const env = installBrowserMocks({ stored: "dark", darkClass: true });
    restorers.push(() => env.restore());

    setThemePreferenceWithTransition("dark");

    assert.equal(env.root.classList.contains(THEME_FADE_CLASS), false);
    assert.equal(env.pendingTimeouts.size, 0);
  });

  it("clears the legacy storage key so old Light/Dark pins do not stick", () => {
    const env = installBrowserMocks({ stored: null, systemDark: true });
    restorers.push(() => env.restore());
    env.store.set(THEME_STORAGE_KEY_LEGACY, "light");

    assert.equal(readStoredTheme(), null);
    assert.equal(env.store.has(THEME_STORAGE_KEY_LEGACY), false);
    assert.equal(readThemePreference(), "system");
    assert.equal(resolveTheme(), "dark");
  });

  it("keeps bootstrap and storage keys aligned", () => {
    const bootstrap = readSrc("routes/__root.tsx");
    assert.match(bootstrap, new RegExp(THEME_STORAGE_KEY));
    assert.match(bootstrap, new RegExp(THEME_STORAGE_KEY_LEGACY));
    assert.match(bootstrap, /removeItem\(legacy\)/);
    assert.match(bootstrap, /dataset\.themePreference/);
    assert.doesNotMatch(bootstrap, /addEventListener\(["']change/);
  });

  it("has no View Transition, circular, overlay, or device-branch theme code", () => {
    const theme = readSrc("lib/theme.ts");
    const rootRoute = readSrc("routes/__root.tsx");

    assert.doesNotMatch(theme, /startViewTransition/);
    assert.doesNotMatch(theme, /THEME_OVERLAY_MEDIA/);
    assert.doesNotMatch(theme, /THEME_VT_/);
    assert.doesNotMatch(theme, /theme-vt/);
    assert.doesNotMatch(theme, /runCircular/);
    assert.doesNotMatch(theme, /supportsThemeViewTransition/);
    assert.doesNotMatch(theme, /prefersThemeOverlayTransition/);
    assert.doesNotMatch(theme, /clip-path/);
    assert.doesNotMatch(theme, /syncBrowserChrome/);
    assert.doesNotMatch(theme, /__resetThemeTransitionLockForTests/);
    assert.doesNotMatch(theme, /themeTransitionInFlight/);
    assert.doesNotMatch(theme, /createElement\("div"\)/);
    assert.doesNotMatch(theme, /setInterval/);
    assert.match(theme, /subscribeToSystemThemeChanges/);
    assert.match(rootRoute, /subscribeToSystemThemeChanges/);

    assert.match(theme, /THEME_FADE_CLASS/);
    assert.match(theme, /THEME_FADE_MS\s*=\s*200/);
    assert.match(
      theme,
      /setThemePreferenceWithTransition\([\s\S]*preference: ThemePreference/,
    );
  });

  it("styles a simple colour fade without circular or View Transition effects", () => {
    const styles = readSrc("styles.css");

    assert.match(styles, /\.dark\s*\{/);
    assert.match(
      styles,
      /@custom-variant dark\s*\(&:where\(\.dark,\s*\.dark \*\)\)/,
    );
    assert.doesNotMatch(styles, /:root\[data-theme-preference="system"\]\s*\{/);
    assert.doesNotMatch(
      styles,
      /@media \(prefers-color-scheme: dark\)[\s\S]*:root\[data-theme-preference="system"\]/,
    );
    assert.match(
      styles,
      /body\s*\{[\s\S]*@apply[\s\S]*dark:bg-\[var\(--nym-dark-background\)\][\s\S]*dark:text-\[var\(--nym-dark-text\)\]/,
    );

    assert.match(styles, /@property --foreground/);
    assert.match(styles, /@property --background/);
    assert.match(styles, /@property --muted-foreground/);
    assert.match(styles, /@property --nav-foreground/);
    assert.match(
      styles,
      /@property --foreground\s*\{[\s\S]*?syntax:\s*"<color>"/,
    );

    assert.match(styles, /html\.theme-fade-active\s*\{/);
    assert.match(styles, /transition-duration:\s*200ms/);
    assert.match(
      styles,
      /html\.theme-fade-active\s*\{[\s\S]*?transition-property:[\s\S]*?--foreground[\s\S]*?--muted-foreground[\s\S]*?--nav-foreground/,
    );

    const tokenFadeBlock = styles.match(
      /html\.theme-fade-active\s*\{[\s\S]*?transition-timing-function:\s*ease;\s*\}/,
    )?.[0];
    assert.ok(tokenFadeBlock, "expected root token fade block");
    assert.doesNotMatch(tokenFadeBlock, /opacity/);
    assert.doesNotMatch(tokenFadeBlock, /filter/);
    assert.doesNotMatch(tokenFadeBlock, /transform/);
    assert.doesNotMatch(tokenFadeBlock, /transition:\s*all/);
    assert.match(styles, /@property --panel/);
    assert.match(styles, /@property --panel-border/);
    assert.match(
      styles,
      /html\.theme-fade-active\s*\{[\s\S]*?transition-property:[\s\S]*?--panel[\s\S]*?--panel-hover/,
    );
    // Borders snap with the theme class — interpolating them washes out mid-fade.
    assert.doesNotMatch(tokenFadeBlock, /--border,/);
    assert.doesNotMatch(tokenFadeBlock, /--panel-border/);
    assert.doesNotMatch(tokenFadeBlock, /--sidebar-border/);
    assert.doesNotMatch(tokenFadeBlock, /--nav-border/);
    assert.doesNotMatch(tokenFadeBlock, /--nav-control-border/);
    assert.doesNotMatch(styles, /theme-fade-border/);

    const descendantFadeGuard = styles.match(
      /html\.theme-fade-active body,[\s\S]*?transition-property:\s*([^;]+);/,
    )?.[1];
    assert.ok(descendantFadeGuard, "expected descendant fade transition guard");
    assert.match(
      descendantFadeGuard,
      /transform,\s*translate,\s*scale,\s*rotate,\s*opacity,\s*filter/,
    );
    assert.doesNotMatch(descendantFadeGuard, /\bcolor\b/);
    assert.doesNotMatch(descendantFadeGuard, /background-color/);
    assert.doesNotMatch(descendantFadeGuard, /border-color/);
    assert.doesNotMatch(descendantFadeGuard, /\bfill\b/);
    assert.doesNotMatch(descendantFadeGuard, /\bstroke\b/);

    assert.match(
      styles,
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*html\.theme-fade-active[\s\S]*transition:\s*none\s*!important/,
    );

    assert.doesNotMatch(styles, /::view-transition/);
    assert.doesNotMatch(styles, /theme-vt/);
    assert.doesNotMatch(styles, /theme-vt-circle-expand/);
    assert.doesNotMatch(styles, /theme-vt-overlay/);
    assert.doesNotMatch(styles, /theme-vt-background/);
    assert.doesNotMatch(styles, /clip-path/);
    assert.doesNotMatch(styles, /will-change/);
    assert.doesNotMatch(styles, /2147483646/);
    assert.equal(THEME_FADE_MS, 200);
  });
});
