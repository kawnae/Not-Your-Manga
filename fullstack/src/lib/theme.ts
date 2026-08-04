/**
 * Client theme preference helpers.
 *
 * THEME_STORAGE_KEY must stay identical to the key in
 * `public/theme-bootstrap.js` (pre-paint bootstrap cannot import this module).
 */

export type Theme = "light" | "dark";

/** Keep in sync with `public/theme-bootstrap.js`. */
export const THEME_STORAGE_KEY = "notyourmanga-theme";

export const THEME_COLOR_SCHEME_MEDIA = "(prefers-color-scheme: dark)";

/**
 * Tablets, phones, narrow viewports, and primary coarse-pointer devices use a
 * behind-content circular background reveal (never View Transitions).
 */
export const THEME_OVERLAY_MEDIA =
  "(max-width: 1023px), (hover: none) and (pointer: coarse)";

/** Matches `--nym-light-background` / meta theme-color for light mode. */
export const THEME_COLOR_LIGHT = "#FFFDFA";

/** Matches `--nym-dark-background` / meta theme-color for dark mode. */
export const THEME_COLOR_DARK = "#1D1D1D";

/** Circular expand duration (desktop VT, desktop overlay, mobile background). */
export const THEME_TRANSITION_MS = 500;

/** Shared while a desktop View Transition is running. */
export const THEME_VT_RUNNING_CLASS = "theme-vt-running";

/** Desktop circular expand via View Transitions. */
export const THEME_VT_CIRCULAR_CLASS = "theme-vt-circular";

/** Active while the mobile/tablet background reveal is running. */
export const THEME_VT_BACKGROUND_ACTIVE_CLASS = "theme-vt-background-active";

/** Smoothly transitions foreground colours while the mobile circle expands. */
export const THEME_VT_UI_TRANSITION_CLASS = "theme-vt-ui-transition";

/** Freezes the pre-transition html background during mobile reveal. */
export const THEME_VT_BASE_BACKGROUND_VAR = "--theme-vt-base-background";

/** True while a theme transition (VT, overlay, or background) is in flight. */
let themeTransitionInFlight = false;

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

export function readStoredTheme(): Theme | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function getSystemTheme(): Theme {
  if (typeof window === "undefined") return "light";

  try {
    return window.matchMedia(THEME_COLOR_SCHEME_MEDIA).matches
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

export function resolveTheme(): Theme {
  return readStoredTheme() ?? getSystemTheme();
}

export function getDocumentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

/**
 * Keep Safari/iOS browser chrome in sync with the *site* theme, not only the
 * OS `prefers-color-scheme` media metas from the document head.
 */
export function syncThemeColorMeta(theme: Theme): void {
  if (typeof document === "undefined") return;

  const content = theme === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
  let meta = document.querySelector(
    'meta[name="theme-color"]:not([media])',
  ) as HTMLMetaElement | null;

  if (!meta) {
    meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.appendChild(meta);
  }

  meta.setAttribute("content", content);
}

export function applyTheme(
  theme: Theme,
  options?: { syncBrowserChrome?: boolean },
): void {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");

  // Defer color-scheme / theme-color during animated transitions so Safari does
  // not dim the page or flash the browser chrome mid-animation.
  if (options?.syncBrowserChrome !== false) {
    root.style.colorScheme = theme;
    syncThemeColorMeta(theme);
  }
}

export function persistTheme(theme: Theme): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage may be unavailable (private mode, security errors).
  }
}

export function setThemePreference(theme: Theme): void {
  applyTheme(theme);
  persistTheme(theme);
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return true;
  }
}

/**
 * True when the device should use the behind-content circular background reveal
 * (never View Transitions).
 */
export function prefersThemeOverlayTransition(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.matchMedia(THEME_OVERLAY_MEDIA).matches;
  } catch {
    return false;
  }
}

/**
 * True when the desktop circular View Transition path may run.
 * Overlay/background devices always return false even if the API exists.
 */
export function supportsThemeViewTransition(): boolean {
  if (typeof document === "undefined") return false;
  if (prefersReducedMotion()) return false;
  if (prefersThemeOverlayTransition()) return false;
  return typeof document.startViewTransition === "function";
}

function resolveToggleOrigin(
  event: Pick<MouseEvent, "clientX" | "clientY" | "currentTarget">,
): { x: number; y: number } {
  const target = event.currentTarget;
  if (
    target &&
    typeof target === "object" &&
    "getBoundingClientRect" in target &&
    typeof (target as { getBoundingClientRect?: unknown })
      .getBoundingClientRect === "function"
  ) {
    const rect = (
      target as { getBoundingClientRect: () => DOMRect }
    ).getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }
  return { x: event.clientX, y: event.clientY };
}

function setThemeVtGeometry(
  element: HTMLElement,
  x: number,
  y: number,
  endRadius: number,
): void {
  element.style.setProperty("--theme-vt-x", `${x}px`);
  element.style.setProperty("--theme-vt-y", `${y}px`);
  element.style.setProperty("--theme-vt-r", `${endRadius}px`);
}

function clearThemeVtGeometry(element: HTMLElement): void {
  element.style.removeProperty("--theme-vt-x");
  element.style.removeProperty("--theme-vt-y");
  element.style.removeProperty("--theme-vt-r");
}

function syncBrowserChrome(theme: Theme): void {
  if (typeof document === "undefined") return;
  document.documentElement.style.colorScheme = theme;
  syncThemeColorMeta(theme);
}

function clearThemeVtClasses(root: HTMLElement): void {
  root.classList.remove(THEME_VT_RUNNING_CLASS, THEME_VT_CIRCULAR_CLASS);
}

function isClipPathTransition(event: TransitionEvent): boolean {
  if (
    event.propertyName !== "clip-path" &&
    event.propertyName !== "-webkit-clip-path"
  ) {
    return false;
  }
  return true;
}

/**
 * Full-page circular reveal via the View Transition API (desktop / laptop).
 * Browser chrome updates wait until the animation finishes.
 */
async function runCircularViewTransition(
  theme: Theme,
  x: number,
  y: number,
  endRadius: number,
): Promise<void> {
  const root = document.documentElement;
  setThemeVtGeometry(root, x, y, endRadius);
  // Solidify backdrop-filter surfaces before the old/new snapshots are taken
  // so the header does not appear to "lose" its blur mid-transition.
  root.classList.add(THEME_VT_RUNNING_CLASS, THEME_VT_CIRCULAR_CLASS);

  const transition = document.startViewTransition(() => {
    applyTheme(theme, { syncBrowserChrome: false });
    persistTheme(theme);
  });

  try {
    await transition.ready;
  } catch {
    clearThemeVtClasses(root);
    clearThemeVtGeometry(root);
    syncBrowserChrome(theme);
    return;
  }

  try {
    await transition.finished;
  } catch {
    // Transition may abort; still finish chrome sync below.
  } finally {
    syncBrowserChrome(theme);
    clearThemeVtClasses(root);
    clearThemeVtGeometry(root);
  }
}

/**
 * Desktop-only foreground circular overlay when View Transitions are unavailable.
 * Expands above page content, then applies the theme under the cover.
 */
function runCircularOverlayTransition(
  theme: Theme,
  x: number,
  y: number,
  endRadius: number,
): Promise<void> {
  return new Promise((resolve) => {
    const layer = document.createElement("div");
    layer.className = "theme-vt-overlay";
    layer.setAttribute("aria-hidden", "true");
    setThemeVtGeometry(layer, x, y, endRadius);
    layer.style.backgroundColor =
      theme === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;
    document.body.appendChild(layer);

    let settled = false;
    let timeoutId = 0;

    const cleanupAndResolve = () => {
      clearThemeVtGeometry(layer);
      if (layer.isConnected) layer.remove();
      resolve();
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);

      applyTheme(theme, { syncBrowserChrome: false });
      persistTheme(theme);

      requestAnimationFrame(() => {
        cleanupAndResolve();
        syncBrowserChrome(theme);
      });
    };

    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target !== layer) return;
      if (!isClipPathTransition(event)) return;
      finish();
    };

    layer.addEventListener("transitionend", onTransitionEnd);
    timeoutId = window.setTimeout(finish, THEME_TRANSITION_MS + 100);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        layer.classList.add("theme-vt-overlay--expand");
      });
    });
  });
}

/**
 * Tablet/phone circular background reveal — expands behind website content.
 * Applies the destination theme early so UI colours transition with the circle,
 * while freezing the original html background and deferring browser chrome.
 * Never calls startViewTransition.
 */
function runCircularBackgroundTransition(
  theme: Theme,
  x: number,
  y: number,
  endRadius: number,
): Promise<void> {
  return new Promise((resolve) => {
    const root = document.documentElement;
    const originalTheme = getDocumentTheme();
    const baseBackground =
      originalTheme === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;

    const layer = document.createElement("div");
    layer.className = "theme-vt-background-reveal";
    layer.setAttribute("aria-hidden", "true");
    setThemeVtGeometry(layer, x, y, endRadius);
    layer.style.backgroundColor =
      theme === "dark" ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;

    root.style.setProperty(THEME_VT_BASE_BACKGROUND_VAR, baseBackground);
    root.classList.add(
      THEME_VT_BACKGROUND_ACTIVE_CLASS,
      THEME_VT_UI_TRANSITION_CLASS,
    );
    // insertBefore (not prepend) — Workers DOM typings collide with Body.prepend.
    document.body.insertBefore(layer, document.body.firstChild);

    // Commit the frozen base background + UI transition class before flipping theme.
    void root.offsetWidth;

    applyTheme(theme, { syncBrowserChrome: false });
    persistTheme(theme);

    let settled = false;
    let timeoutId = 0;

    const cleanupLayer = () => {
      clearThemeVtGeometry(layer);
      if (layer.isConnected) layer.remove();
      root.classList.remove(
        THEME_VT_BACKGROUND_ACTIVE_CLASS,
        THEME_VT_UI_TRANSITION_CLASS,
      );
      root.style.removeProperty(THEME_VT_BASE_BACKGROUND_VAR);
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      layer.removeEventListener("transitionend", onTransitionEnd);

      // Theme is already applied; wait one paint then tear down animation chrome.
      requestAnimationFrame(() => {
        cleanupLayer();
        syncBrowserChrome(theme);
        resolve();
      });
    };

    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.target !== layer) return;
      if (!isClipPathTransition(event)) return;
      finish();
    };

    layer.addEventListener("transitionend", onTransitionEnd);
    timeoutId = window.setTimeout(finish, THEME_TRANSITION_MS + 100);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        layer.classList.add("theme-vt-background-reveal--expand");
      });
    });
  });
}

/**
 * Apply a theme with motion:
 * - Desktop / laptop: circular View Transition (foreground overlay fallback)
 * - Tablet / phone: behind-content circular background reveal (never VT)
 */
export async function setThemePreferenceWithTransition(
  theme: Theme,
  event: Pick<MouseEvent, "clientX" | "clientY" | "currentTarget">,
): Promise<void> {
  if (typeof document === "undefined") {
    setThemePreference(theme);
    return;
  }

  if (getDocumentTheme() === theme) return;

  // Ignore overlapping toggles so rapid taps cannot stack layers / VTs
  // or leave geometry behind.
  if (themeTransitionInFlight) return;

  if (prefersReducedMotion()) {
    setThemePreference(theme);
    return;
  }

  const { x, y } = resolveToggleOrigin(event);
  const useBackgroundReveal = prefersThemeOverlayTransition();
  const endRadius = useBackgroundReveal
    ? Math.hypot(window.innerWidth, window.innerHeight) + 4
    : Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y),
      );

  themeTransitionInFlight = true;
  try {
    if (useBackgroundReveal) {
      await runCircularBackgroundTransition(theme, x, y, endRadius);
      return;
    }

    if (supportsThemeViewTransition()) {
      await runCircularViewTransition(theme, x, y, endRadius);
      return;
    }

    await runCircularOverlayTransition(theme, x, y, endRadius);
  } finally {
    themeTransitionInFlight = false;
  }
}

/** Test-only: release the transition lock if a prior test left it set. */
export function __resetThemeTransitionLockForTests(): void {
  themeTransitionInFlight = false;
}
