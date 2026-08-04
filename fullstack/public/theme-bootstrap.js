/**
 * Pre-paint theme bootstrap.
 *
 * Keep THEME_STORAGE_KEY in sync with `src/lib/theme.ts` (THEME_STORAGE_KEY).
 * This file lives in `public/` and cannot import the TypeScript helper.
 */
(function () {
  var STORAGE_KEY = "notyourmanga-theme";
  var theme = "light";

  try {
    var stored = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
    } catch (_storageError) {
      stored = null;
    }

    if (stored === "light" || stored === "dark") {
      theme = stored;
    } else if (
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      theme = "dark";
    }
  } catch (_resolveError) {
    theme = "light";
  }

  var root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  root.style.colorScheme = theme;

  // Keep Safari chrome in sync with the site theme (not only OS preference).
  // Must match THEME_COLOR_LIGHT / THEME_COLOR_DARK in src/lib/theme.ts.
  try {
    var themeColor = theme === "dark" ? "#1D1D1D" : "#FFFDFA";
    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      if (document.head) {
        document.head.appendChild(meta);
      }
    }
    if (meta) {
      meta.setAttribute("content", themeColor);
    }
  } catch (_themeColorError) {
    // Ignore — chrome color is cosmetic.
  }
})();
