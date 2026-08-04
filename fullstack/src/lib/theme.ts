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

/** Matches `--nym-light-background` / meta theme-color for light mode. */
export const THEME_COLOR_LIGHT = "#FFFDFA";

/** Matches `--nym-dark-background` / meta theme-color for dark mode. */
export const THEME_COLOR_DARK = "#1D1D1D";

/** Matches the light-dark expand demo transition timing. */
export const THEME_TRANSITION_MS = 500;

/** Applied while a circular theme transition is in progress. */
export const THEME_VT_ACTIVE_CLASS = "theme-vt-active";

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

  // Defer color-scheme / theme-color during View Transitions so Safari does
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
    return false;
  }
}

/** True when the circular View Transition path can run. */
export function supportsCircularThemeViewTransition(): boolean {
  if (typeof document === "undefined") return false;
  if (prefersReducedMotion()) return false;
  return typeof document.startViewTransition === "function";
}

function resolveToggleOrigin(
  event: Pick<MouseEvent, "clientX" | "clientY" | "currentTarget">,
): { x: number; y: number } {
  const target = event.currentTarget;
  if (target instanceof Element) {
    const rect = target.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
  }
  return { x: event.clientX, y: event.clientY };
}

function setThemeVtGeometry(
  root: HTMLElement,
  x: number,
  y: number,
  endRadius: number,
): void {
  root.style.setProperty("--theme-vt-x", `${x}px`);
  root.style.setProperty("--theme-vt-y", `${y}px`);
  root.style.setProperty("--theme-vt-r", `${endRadius}px`);
}

function clearThemeVtGeometry(root: HTMLElement): void {
  root.style.removeProperty("--theme-vt-x");
  root.style.removeProperty("--theme-vt-y");
  root.style.removeProperty("--theme-vt-r");
}

function syncBrowserChrome(theme: Theme): void {
  if (typeof document === "undefined") return;
  document.documentElement.style.colorScheme = theme;
  syncThemeColorMeta(theme);
}

/**
 * Full-page circular reveal via the View Transition API.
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
  root.classList.add(THEME_VT_ACTIVE_CLASS);

  const transition = document.startViewTransition(() => {
    applyTheme(theme, { syncBrowserChrome: false });
    persistTheme(theme);
  });

  try {
    await transition.ready;
  } catch {
    root.classList.remove(THEME_VT_ACTIVE_CLASS);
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
    root.classList.remove(THEME_VT_ACTIVE_CLASS);
    clearThemeVtGeometry(root);
  }
}

/**
 * Clip-path color wipe used when View Transitions are unavailable.
 * Still expands from the toggle so motion is preserved.
 */
function runCircularOverlayFallback(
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
    const finish = () => {
      if (settled) return;
      settled = true;
      setThemePreference(theme);
      layer.remove();
      resolve();
    };

    layer.addEventListener("transitionend", finish, { once: true });
    window.setTimeout(finish, THEME_TRANSITION_MS + 100);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        layer.classList.add("theme-vt-overlay--expand");
      });
    });
  });
}

/**
 * Apply a theme with a circular expand transition originating from the
 * toggle control (adapted from the light-dark-effect blender expand).
 *
 * Uses View Transitions when available, with Safari/Android mitigations.
 * Falls back to a clip-path overlay wipe when VT is missing or reduced motion
 * is not requested but VT is unsupported.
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

  if (prefersReducedMotion()) {
    setThemePreference(theme);
    return;
  }

  const { x, y } = resolveToggleOrigin(event);
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  if (supportsCircularThemeViewTransition()) {
    await runCircularViewTransition(theme, x, y, endRadius);
    return;
  }

  await runCircularOverlayFallback(theme, x, y, endRadius);
}
