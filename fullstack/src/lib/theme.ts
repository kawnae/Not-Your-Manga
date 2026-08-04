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

export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;

  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
  syncThemeColorMeta(theme);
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

/**
 * Circular root View Transitions are unreliable on mobile WebKit and Android
 * Chrome: brightness dips, browser-chrome flashes, and clip-path glitches.
 * Desktop Chromium keeps the expand animation.
 */
export function supportsCircularThemeViewTransition(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  if (prefersReducedMotion()) return false;
  if (typeof document.startViewTransition !== "function") return false;

  const ua = navigator.userAgent || "";

  // iPhone / iPod / classic iPad UA
  if (/iP(hone|od|ad)/i.test(ua)) return false;

  // iPadOS desktop-class Safari UA (reports as MacIntel with touch)
  if (
    navigator.platform === "MacIntel" &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1
  ) {
    return false;
  }

  // Android Chromium — clip-path on ::view-transition-new(root) often glitches
  if (/Android/i.test(ua)) return false;

  // Desktop Safari / other WebKit without Chromium — color-scheme + VT quirks
  const isWebKit = /\bAppleWebKit\b/i.test(ua);
  const isChromium = /\b(Chrome|Chromium|CriOS|Edg)\b/i.test(ua);
  if (isWebKit && !isChromium) return false;

  return true;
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

/**
 * Apply a theme with a circular expand transition originating from the
 * toggle control (adapted from the light-dark-effect blender expand).
 *
 * Falls back to an instant switch on browsers where root View Transitions
 * produce known visual defects (iOS, iPadOS, Android, desktop Safari).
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

  if (!supportsCircularThemeViewTransition()) {
    setThemePreference(theme);
    return;
  }

  const { x, y } = resolveToggleOrigin(event);
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );

  const transition = document.startViewTransition(() => {
    setThemePreference(theme);
  });

  try {
    await transition.ready;
  } catch {
    return;
  }

  document.documentElement.animate(
    {
      clipPath: [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${endRadius}px at ${x}px ${y}px)`,
      ],
    },
    {
      duration: THEME_TRANSITION_MS,
      easing: "ease",
      pseudoElement: "::view-transition-new(root)",
    },
  );
}
