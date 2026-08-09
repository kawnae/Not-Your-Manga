/**
 * Client theme preference helpers.
 *
 * THEME_STORAGE_KEY must stay identical to the key in the pre-paint bootstrap
 * in `src/routes/__root.tsx` (that inline script cannot import this module).
 *
 * System mode resolves to light/dark via `matchMedia` and applies the same
 * `.dark` class as an explicit Dark choice. Do not rely on CSS
 * `prefers-color-scheme` for token colours — `@property` + higher-specificity
 * `:root[data-theme-preference=system]` rules previously left the UI half
 * light / half dark.
 */

export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

/** Keep in sync with the inline bootstrap in `src/routes/__root.tsx`. */
export const THEME_STORAGE_KEY = "notyourmanga-theme-v2";

/** Pre-v2 key — cleared on boot so stale Light/Dark pins do not block System. */
export const THEME_STORAGE_KEY_LEGACY = "notyourmanga-theme";

export const THEME_COLOR_SCHEME_MEDIA = "(prefers-color-scheme: dark)";

/** Matches `--nym-light-background` / meta theme-color for light mode. */
export const THEME_COLOR_LIGHT = "#FFFDFA";

/** Matches `--nym-dark-background` / meta theme-color for dark mode. */
export const THEME_COLOR_DARK = "#1D1D1D";

/** Temporary class enabling CSS colour transitions during a theme toggle. */
export const THEME_FADE_CLASS = "theme-fade-active";

/** Duration of the theme colour fade (must match styles.css). */
export const THEME_FADE_MS = 200;

let fadeCleanupTimer: number | null = null;

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "system" || isTheme(value);
}

export function readStoredTheme(): Theme | null {
  if (typeof window === "undefined") return null;

  try {
    // Drop the pre-v2 key once so older Light/Dark pins cannot override System.
    window.localStorage.removeItem(THEME_STORAGE_KEY_LEGACY);
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function readThemePreference(): ThemePreference {
  if (typeof document !== "undefined") {
    const active = document.documentElement.dataset.themePreference;
    if (isThemePreference(active)) return active;
  }
  return readStoredTheme() ?? "system";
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

export function resolveTheme(
  preference: ThemePreference = readThemePreference(),
): Theme {
  if (preference === "system") return getSystemTheme();
  return preference;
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

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  // Always pin to the resolved theme so UA form controls match our tokens.
  // Never leave `color-scheme: light dark` — that lets the browser paint
  // native widgets from the OS while our CSS stays on a stale class.
  root.style.colorScheme = theme;
  syncThemeColorMeta(theme);
}

export function persistTheme(preference: ThemePreference): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.themePreference = preference;
  }
  if (typeof window === "undefined") return;

  try {
    if (preference === "system") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, preference);
    }
  } catch {
    // Storage may be unavailable (private mode, security errors).
  }
}

export function setThemePreference(preference: ThemePreference): void {
  applyTheme(resolveTheme(preference));
  persistTheme(preference);
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return true;
  }
}

function applyResolvedThemeWithTransition(theme: Theme): void {
  if (typeof document === "undefined") return;
  if (getDocumentTheme() === theme) {
    // Still refresh meta / color-scheme when the class already matches.
    applyTheme(theme);
    return;
  }

  if (prefersReducedMotion()) {
    applyTheme(theme);
    return;
  }

  const root = document.documentElement;
  root.classList.add(THEME_FADE_CLASS);

  // Commit the transition class before changing CSS variables.
  void root.offsetWidth;

  applyTheme(theme);

  if (fadeCleanupTimer !== null) {
    window.clearTimeout(fadeCleanupTimer);
  }

  fadeCleanupTimer = window.setTimeout(() => {
    root.classList.remove(THEME_FADE_CLASS);
    fadeCleanupTimer = null;
  }, THEME_FADE_MS);
}

/**
 * Apply a theme with a short CSS colour fade on every device.
 * Reduced-motion users get an immediate change with no fade class.
 */
export function setThemePreferenceWithTransition(
  preference: ThemePreference,
): void {
  const theme = resolveTheme(preference);

  if (typeof document === "undefined") {
    persistTheme(preference);
    return;
  }

  persistTheme(preference);
  applyResolvedThemeWithTransition(theme);
}

type MediaChangeListener = (event: MediaQueryListEvent) => void;

function listenToMediaChange(
  media: MediaQueryList,
  listener: MediaChangeListener,
): () => void {
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }

  // Safari < 14
  const legacy = media as MediaQueryList & {
    addListener?: (listener: MediaChangeListener) => void;
    removeListener?: (listener: MediaChangeListener) => void;
  };
  legacy.addListener?.(listener);
  return () => legacy.removeListener?.(listener);
}

/**
 * Keep the resolved `.dark` class in sync while preference is `system`.
 * Call once from the root layout; returns an unsubscribe.
 */
export function subscribeToSystemThemeChanges(): () => void {
  if (typeof window === "undefined") return () => undefined;

  let media: MediaQueryList;
  try {
    media = window.matchMedia(THEME_COLOR_SCHEME_MEDIA);
  } catch {
    return () => undefined;
  }

  const sync = () => {
    if (readThemePreference() !== "system") return;
    applyResolvedThemeWithTransition(getSystemTheme());
  };

  // Align immediately after hydration (bootstrap may be stale vs OS).
  sync();

  return listenToMediaChange(media, sync);
}
