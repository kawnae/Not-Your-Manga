/**
 * Temporary development preview gate for the admin UI.
 * Not authorization. Task 5 replaces this with requireAdmin().
 *
 * - Default: false
 * - Never uses a VITE_ prefix
 * - Never enabled automatically in production deployments
 */

function isLocalDevelopmentHost(): boolean {
  const appUrl = process.env.APP_URL ?? process.env.VITE_APP_URL ?? "";
  try {
    if (appUrl) {
      const host = new URL(appUrl).hostname;
      if (host === "localhost" || host === "127.0.0.1") return true;
    }
  } catch {
    // ignore malformed APP_URL
  }

  return process.env.NODE_ENV !== "production";
}

/**
 * Server-only. Returns true only when ADMIN_UI_PREVIEW=true and the app
 * is running in a local development context.
 */
export function isAdminUiPreviewEnabled(): boolean {
  if (process.env.ADMIN_UI_PREVIEW !== "true") {
    return false;
  }

  // Never treat production deployments as preview-capable.
  if (!isLocalDevelopmentHost()) {
    return false;
  }

  return true;
}
