import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { afterEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  THEME_OVERLAY_MEDIA,
  THEME_STORAGE_KEY,
  THEME_VT_BACKGROUND_ACTIVE_CLASS,
  THEME_VT_BASE_BACKGROUND_VAR,
  THEME_VT_UI_TRANSITION_CLASS,
  __resetThemeTransitionLockForTests,
  applyTheme,
  getDocumentTheme,
  getSystemTheme,
  isTheme,
  prefersThemeOverlayTransition,
  readStoredTheme,
  resolveTheme,
  setThemePreference,
  setThemePreferenceWithTransition,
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

type OverlayLayer = {
  className: string;
  classList: {
    add: (token: string) => void;
    contains: (token: string) => boolean;
  };
  style: {
    backgroundColor: string;
    setProperty: (name: string, value: string) => void;
    removeProperty: (name: string) => void;
    props: Map<string, string>;
  };
  isConnected: boolean;
  setAttribute: (name: string, value: string) => void;
  addEventListener: (
    type: string,
    listener: (event: { target: OverlayLayer; propertyName: string }) => void,
  ) => void;
  removeEventListener: (
    type: string,
    listener: (event: { target: OverlayLayer; propertyName: string }) => void,
  ) => void;
  remove: () => void;
  listeners: Array<
    (event: { target: OverlayLayer; propertyName: string }) => void
  >;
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
  /** When true, THEME_OVERLAY_MEDIA matches (tablet/phone). Default false = desktop. */
  overlayViewport?: boolean;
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

  const rootProps = new Map<string, string>();
  const root = {
    offsetWidth: 390,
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
      setProperty: (name: string, value: string) => {
        rootProps.set(name, value);
      },
      removeProperty: (name: string) => {
        rootProps.delete(name);
      },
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

  const bodyChildren: OverlayLayer[] = [];
  const body = {
    firstChild: null as OverlayLayer | null,
    appendChild: (node: OverlayLayer) => {
      node.isConnected = true;
      bodyChildren.push(node);
      body.firstChild = bodyChildren[0] ?? null;
      return node;
    },
    prepend: (node: OverlayLayer) => {
      node.isConnected = true;
      bodyChildren.unshift(node);
      body.firstChild = bodyChildren[0] ?? null;
      return node;
    },
    insertBefore: (node: OverlayLayer, _reference: OverlayLayer | null) => {
      node.isConnected = true;
      bodyChildren.unshift(node);
      body.firstChild = bodyChildren[0] ?? null;
      return node;
    },
  };

  let viewTransitionCalls = 0;
  const createdLayers: OverlayLayer[] = [];

  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousLocalStorage = (globalThis as { localStorage?: FakeStorage })
    .localStorage;
  const previousNavigator = (globalThis as { navigator?: Navigator }).navigator;
  const previousRaf = globalThis.requestAnimationFrame;
  const previousSetTimeout = globalThis.setTimeout;
  const previousClearTimeout = globalThis.clearTimeout;

  const rafQueue: Array<() => void> = [];
  const timeoutQueue: Array<() => void> = [];
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    configurable: true,
    writable: true,
    value: (cb: FrameRequestCallback) => {
      rafQueue.push(() => cb(0));
      return rafQueue.length;
    },
  });

  Object.defineProperty(globalThis, "setTimeout", {
    configurable: true,
    writable: true,
    value: ((handler: TimerHandler) => {
      if (typeof handler === "function") {
        timeoutQueue.push(() => {
          (handler as () => void)();
        });
      }
      return timeoutQueue.length;
    }) as typeof setTimeout,
  });

  Object.defineProperty(globalThis, "clearTimeout", {
    configurable: true,
    writable: true,
    value: ((id?: number) => {
      if (typeof id === "number" && id > 0) {
        timeoutQueue[id - 1] = () => {};
      }
    }) as typeof clearTimeout,
  });

  Object.defineProperty(globalThis, "window", {
    configurable: true,
    writable: true,
    value: {
      localStorage,
      innerWidth: 390,
      innerHeight: 844,
      matchMedia: (query: string) => {
        if (options.matchMediaThrows) {
          throw new Error("matchMedia blocked");
        }
        if (query.includes("prefers-reduced-motion")) {
          return { matches: Boolean(options.reducedMotion) };
        }
        if (
          query === THEME_OVERLAY_MEDIA ||
          query.includes("max-width: 1023px") ||
          (query.includes("hover: none") && query.includes("pointer: coarse"))
        ) {
          return { matches: Boolean(options.overlayViewport) };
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
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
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
      body,
      querySelector: (selector: string) => {
        if (selector === 'meta[name="theme-color"]:not([media])') {
          return headChildren.includes(themeColorMeta) ? themeColorMeta : null;
        }
        return null;
      },
      createElement: (tag: string) => {
        if (tag === "meta") return themeColorMeta;
        if (tag === "div") {
          const props = new Map<string, string>();
          const tokens = new Set<string>();
          const layer: OverlayLayer = {
            className: "",
            classList: {
              add: (token: string) => {
                tokens.add(token);
              },
              contains: (token: string) => tokens.has(token),
            },
            style: {
              backgroundColor: "",
              props,
              setProperty: (name: string, value: string) => {
                props.set(name, value);
              },
              removeProperty: (name: string) => {
                props.delete(name);
              },
            },
            isConnected: false,
            listeners: [],
            setAttribute: () => {},
            addEventListener: (_type, listener) => {
              layer.listeners.push(listener);
            },
            removeEventListener: (_type, listener) => {
              const index = layer.listeners.indexOf(listener);
              if (index >= 0) layer.listeners.splice(index, 1);
            },
            remove: () => {
              layer.isConnected = false;
              const index = bodyChildren.indexOf(layer);
              if (index >= 0) bodyChildren.splice(index, 1);
              body.firstChild = bodyChildren[0] ?? null;
            },
          };
          createdLayers.push(layer);
          return layer;
        }
        throw new Error(`unexpected createElement(${tag})`);
      },
      startViewTransition: options.startViewTransition
        ? (update?: () => void) => {
            viewTransitionCalls += 1;
            update?.();
            return {
              ready: Promise.resolve(),
              finished: Promise.resolve(),
            };
          }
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
    rootProps,
    store,
    themeColorMeta,
    bodyChildren,
    createdLayers,
    get overlays() {
      return createdLayers.filter((layer) =>
        layer.className.includes("theme-vt-overlay"),
      );
    },
    get backgrounds() {
      return createdLayers.filter((layer) =>
        layer.className.includes("theme-vt-background-reveal"),
      );
    },
    rafQueue,
    timeoutQueue,
    get viewTransitionCalls() {
      return viewTransitionCalls;
    },
    flushRaf(times = 1) {
      for (let i = 0; i < times; i += 1) {
        const next = rafQueue.shift();
        if (!next) break;
        next();
      }
    },
    flushAllRaf() {
      while (rafQueue.length > 0) {
        rafQueue.shift()?.();
      }
    },
    flushTimeouts() {
      const pending = timeoutQueue.splice(0, timeoutQueue.length);
      for (const run of pending) run();
    },
    restore() {
      __resetThemeTransitionLockForTests();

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

      Object.defineProperty(globalThis, "requestAnimationFrame", {
        configurable: true,
        writable: true,
        value: previousRaf,
      });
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
    },
  };
}

describe("theme helpers", () => {
  const restorers: Array<() => void> = [];

  afterEach(() => {
    while (restorers.length > 0) {
      restorers.pop()?.();
    }
    __resetThemeTransitionLockForTests();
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

  it("uses circular View Transitions on desktop and background reveals on touch devices", () => {
    const desktop = installBrowserMocks({
      startViewTransition: true,
      overlayViewport: false,
    });
    restorers.push(desktop.restore);
    assert.equal(prefersThemeOverlayTransition(), false);
    assert.equal(supportsThemeViewTransition(), true);
    desktop.restore();

    const desktopNoVt = installBrowserMocks({
      startViewTransition: false,
      overlayViewport: false,
    });
    restorers.push(desktopNoVt.restore);
    assert.equal(prefersThemeOverlayTransition(), false);
    assert.equal(supportsThemeViewTransition(), false);
    desktopNoVt.restore();

    const devices = [
      {
        label: "iPhone",
        userAgent:
          "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15",
      },
      {
        label: "iPad",
        userAgent:
          "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15",
      },
      {
        label: "Android phone",
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36",
      },
      {
        label: "Android tablet",
        userAgent:
          "Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Safari/537.36",
      },
    ] as const;

    for (const device of devices) {
      const env = installBrowserMocks({
        startViewTransition: true,
        overlayViewport: true,
        userAgent: device.userAgent,
        maxTouchPoints: 5,
      });
      restorers.push(env.restore);
      assert.equal(
        prefersThemeOverlayTransition(),
        true,
        `${device.label} should prefer the circular background reveal`,
      );
      assert.equal(
        supportsThemeViewTransition(),
        false,
        `${device.label} must not use View Transitions`,
      );
      env.restore();
    }

    const reduced = installBrowserMocks({
      startViewTransition: true,
      reducedMotion: true,
      overlayViewport: false,
    });
    restorers.push(reduced.restore);
    assert.equal(supportsThemeViewTransition(), false);
  });

  it("never calls startViewTransition on mobile background-reveal viewports", async () => {
    const env = installBrowserMocks({
      stored: "light",
      startViewTransition: true,
      overlayViewport: true,
    });
    restorers.push(env.restore);

    const event = {
      clientX: 10,
      clientY: 10,
      currentTarget: {
        getBoundingClientRect: () => ({
          left: 0,
          top: 0,
          width: 40,
          height: 40,
        }),
      },
    };

    const pending = setThemePreferenceWithTransition("dark", event as never);
    env.flushRaf(2);
    env.flushTimeouts();
    env.flushAllRaf();
    await pending;

    assert.equal(env.viewTransitionCalls, 0);
    assert.equal(env.backgrounds.length, 1);
    assert.equal(env.overlays.length, 0);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.store.get(THEME_STORAGE_KEY), "dark");
    assert.equal(env.root.style.colorScheme, "dark");
    assert.equal(env.bodyChildren.length, 0);
    assert.equal(
      env.root.classList.contains(THEME_VT_BACKGROUND_ACTIVE_CLASS),
      false,
    );
  });

  it("applies the destination theme while the background circle expands and defers browser chrome", async () => {
    const env = installBrowserMocks({
      stored: "light",
      startViewTransition: true,
      overlayViewport: true,
    });
    restorers.push(env.restore);

    const event = {
      clientX: 20,
      clientY: 20,
      currentTarget: null,
    };

    const pending = setThemePreferenceWithTransition("dark", event as never);

    // Destination theme is applied before the circle finishes expanding.
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.store.get(THEME_STORAGE_KEY), "dark");
    assert.equal(env.root.style.colorScheme, "");
    assert.equal(env.themeColorMeta.content, "");
    assert.equal(
      env.rootProps.get(THEME_VT_BASE_BACKGROUND_VAR),
      THEME_COLOR_LIGHT,
    );
    assert.equal(
      env.root.classList.contains(THEME_VT_BACKGROUND_ACTIVE_CLASS),
      true,
    );
    assert.equal(
      env.root.classList.contains(THEME_VT_UI_TRANSITION_CLASS),
      true,
    );

    env.flushRaf(2);

    const layer = env.backgrounds[0];
    assert.ok(layer);
    assert.equal(layer.className, "theme-vt-background-reveal");
    assert.equal(layer.style.backgroundColor, THEME_COLOR_DARK);
    assert.equal(
      layer.classList.contains("theme-vt-background-reveal--expand"),
      true,
    );
    assert.equal(env.bodyChildren[0], layer);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.style.colorScheme, "");

    // Circle completion — chrome still deferred until cleanup paint.
    layer.listeners[0]?.({ target: layer, propertyName: "clip-path" });
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.style.colorScheme, "");
    assert.equal(env.bodyChildren.length, 1);
    assert.equal(
      env.root.classList.contains(THEME_VT_BACKGROUND_ACTIVE_CLASS),
      true,
    );
    assert.equal(
      env.root.classList.contains(THEME_VT_UI_TRANSITION_CLASS),
      true,
    );

    env.flushRaf(1);
    await pending;

    assert.equal(env.bodyChildren.length, 0);
    assert.equal(env.root.style.colorScheme, "dark");
    assert.equal(env.themeColorMeta.content, THEME_COLOR_DARK);
    assert.equal(layer.style.props.size, 0);
    assert.equal(env.rootProps.has(THEME_VT_BASE_BACKGROUND_VAR), false);
    assert.equal(
      env.root.classList.contains(THEME_VT_BACKGROUND_ACTIVE_CLASS),
      false,
    );
    assert.equal(
      env.root.classList.contains(THEME_VT_UI_TRANSITION_CLASS),
      false,
    );
  });

  it("uses View Transitions on desktop when available", async () => {
    const env = installBrowserMocks({
      stored: "light",
      startViewTransition: true,
      overlayViewport: false,
    });
    restorers.push(env.restore);

    await setThemePreferenceWithTransition("dark", {
      clientX: 12,
      clientY: 12,
      currentTarget: null,
    } as never);

    assert.equal(env.viewTransitionCalls, 1);
    assert.equal(env.overlays.length, 0);
    assert.equal(env.backgrounds.length, 0);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.style.colorScheme, "dark");
    assert.equal(env.rootProps.size, 0);
  });

  it("falls back to the foreground circular overlay on desktop without View Transitions", async () => {
    const env = installBrowserMocks({
      stored: "light",
      startViewTransition: false,
      overlayViewport: false,
    });
    restorers.push(env.restore);

    const pending = setThemePreferenceWithTransition("dark", {
      clientX: 12,
      clientY: 12,
      currentTarget: null,
    } as never);
    env.flushRaf(2);
    env.flushTimeouts();
    env.flushAllRaf();
    await pending;

    assert.equal(env.viewTransitionCalls, 0);
    assert.equal(env.overlays.length, 1);
    assert.equal(env.backgrounds.length, 0);
    assert.equal(env.overlays[0]?.className, "theme-vt-overlay");
    assert.equal(getDocumentTheme(), "dark");
  });

  it("switches themes immediately when reduced motion is preferred", async () => {
    const env = installBrowserMocks({
      stored: "light",
      startViewTransition: true,
      reducedMotion: true,
      overlayViewport: true,
    });
    restorers.push(env.restore);

    await setThemePreferenceWithTransition("dark", {
      clientX: 1,
      clientY: 1,
      currentTarget: null,
    } as never);

    assert.equal(env.viewTransitionCalls, 0);
    assert.equal(env.overlays.length, 0);
    assert.equal(env.backgrounds.length, 0);
    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.root.style.colorScheme, "dark");
  });

  it("ignores overlapping toggle requests while a background reveal is running", async () => {
    const env = installBrowserMocks({
      stored: "light",
      startViewTransition: true,
      overlayViewport: true,
    });
    restorers.push(env.restore);

    const event = {
      clientX: 8,
      clientY: 8,
      currentTarget: null,
    };

    const first = setThemePreferenceWithTransition("dark", event as never);
    env.flushRaf(2);
    assert.equal(env.backgrounds.length, 1);

    await setThemePreferenceWithTransition("light", event as never);
    assert.equal(env.backgrounds.length, 1);
    assert.equal(env.viewTransitionCalls, 0);

    env.backgrounds[0]?.listeners[0]?.({
      target: env.backgrounds[0],
      propertyName: "clip-path",
    });
    env.flushAllRaf();
    await first;

    assert.equal(getDocumentTheme(), "dark");
    assert.equal(env.store.get(THEME_STORAGE_KEY), "dark");
    assert.equal(env.bodyChildren.length, 0);
    assert.equal(
      env.root.classList.contains(THEME_VT_BACKGROUND_ACTIVE_CLASS),
      false,
    );
  });

  it("source contract keeps desktop VT, desktop overlay, and mobile background paths", () => {
    const theme = readSrc("lib/theme.ts");
    assert.match(theme, /THEME_OVERLAY_MEDIA/);
    assert.match(theme, /prefersThemeOverlayTransition/);
    assert.match(theme, /THEME_VT_CIRCULAR_CLASS/);
    assert.match(theme, /THEME_VT_BACKGROUND_ACTIVE_CLASS/);
    assert.match(theme, /THEME_VT_UI_TRANSITION_CLASS/);
    assert.match(theme, /THEME_VT_BASE_BACKGROUND_VAR/);
    assert.match(theme, /runCircularViewTransition/);
    assert.match(theme, /runCircularOverlayTransition/);
    assert.match(theme, /runCircularBackgroundTransition/);
    assert.match(theme, /theme-vt-background-reveal/);
    assert.match(theme, /offsetWidth/);
    assert.match(theme, /body\.insertBefore/);
    assert.doesNotMatch(theme, /body\.prepend/);
    assert.match(theme, /themeTransitionInFlight/);
    assert.match(theme, /syncBrowserChrome:\s*false/);
    assert.match(
      theme,
      /Math\.hypot\(window\.innerWidth,\s*window\.innerHeight\)\s*\+\s*4/,
    );
    assert.doesNotMatch(theme, /THEME_FADE_MEDIA/);
    assert.doesNotMatch(theme, /THEME_FADE_MS/);
    assert.doesNotMatch(theme, /THEME_VT_FADE_CLASS/);
    assert.doesNotMatch(theme, /runFadeViewTransition/);
    assert.doesNotMatch(theme, /theme-vt-fade/);
    assert.doesNotMatch(theme, /navigator\.userAgent/);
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
    assert.match(styles, /\.theme-vt-overlay--expand/);
    assert.match(styles, /\.theme-vt-background-reveal/);
    assert.match(styles, /\.theme-vt-background-reveal--expand/);
    assert.match(styles, /html\.theme-vt-background-active/);
    assert.match(styles, /html\.theme-vt-ui-transition/);
    assert.match(
      styles,
      /html\.theme-vt-background-active\s*\{[\s\S]*?background-color:\s*var\(--theme-vt-base-background\)\s*!important/,
    );
    assert.match(
      styles,
      /html\.theme-vt-background-active body\s*\{[\s\S]*?isolation:\s*isolate[\s\S]*?background-color:\s*transparent\s*!important/,
    );
    assert.match(
      styles,
      /html\.theme-vt-ui-transition body[\s\S]*?transition-property:[\s\S]*?color[\s\S]*?background-color[\s\S]*?border-color[\s\S]*?fill[\s\S]*?stroke/,
    );
    assert.match(
      styles,
      /html\.theme-vt-ui-transition[\s\S]*?transition-duration:\s*400ms/,
    );
    assert.match(
      styles,
      /html\.theme-vt-ui-transition[\s\S]*?transition-delay:\s*60ms/,
    );
    assert.doesNotMatch(
      styles,
      /html\.theme-vt-ui-transition body[\s\S]{0,500}transition-property:[^;]*opacity/,
    );
    assert.doesNotMatch(
      styles,
      /html\.theme-vt-ui-transition body[\s\S]{0,500}transition-property:[^;]*filter/,
    );
    assert.doesNotMatch(
      styles,
      /html\.theme-vt-ui-transition body[\s\S]{0,500}transition-property:[^;]*transform/,
    );
    assert.match(styles, /will-change:\s*clip-path/);
    assert.match(styles, /backface-visibility:\s*hidden/);
    assert.match(styles, /transform:\s*translateZ\(0\)/);
    assert.match(
      styles,
      /html\.theme-vt-circular::view-transition-group\(root\)/,
    );
    assert.match(
      styles,
      /html\.theme-vt-circular::view-transition-new\(root\)\s*\{[\s\S]*?animation:\s*theme-vt-circle-expand/,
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

    const overlayBlock = styles.match(
      /\.theme-vt-overlay\s*\{[\s\S]*?\n {2}\}/,
    );
    assert.ok(overlayBlock, "overlay rules must exist");
    assert.match(overlayBlock[0], /z-index:\s*2147483646/);
    assert.doesNotMatch(overlayBlock[0], /opacity/);
    assert.doesNotMatch(overlayBlock[0], /filter:/);
    assert.doesNotMatch(overlayBlock[0], /mix-blend-mode/);

    assert.match(
      styles,
      /\n {2}\.theme-vt-background-reveal\s*\{[\s\S]*?z-index:\s*-1/,
    );
    assert.match(
      styles,
      /html\.theme-vt-ui-transition \.theme-vt-background-reveal\s*\{[\s\S]*?clip-path/,
    );
    assert.doesNotMatch(
      styles,
      /\n {2}\.theme-vt-background-reveal\s*\{[^}]*z-index:\s*2147483646/,
    );
    assert.doesNotMatch(
      styles,
      /\n {2}\.theme-vt-background-reveal\s*\{[^}]*opacity/,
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
