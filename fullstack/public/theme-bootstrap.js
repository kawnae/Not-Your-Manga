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
})();
