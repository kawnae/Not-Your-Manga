import { createServerFn } from "@tanstack/react-start";

import {
  toAdminPortalAccess,
  type AdminPortalAccess,
} from "@/lib/admin/access.logic";
import { requireAdmin } from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";
import { requireAuthMiddleware } from "@/lib/auth/middleware";
import { getRouteAccessContext } from "@/lib/auth/route-access.functions";

export type { AdminPortalAccess };

/**
 * Server-validated admin portal access for route beforeLoad.
 * Prefer sharing `routeAccess` from the root layout when already loaded.
 * Independently checks trusted user_roles — not metadata or preview flags.
 */
export const getAdminPortalAccess = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminPortalAccess> => {
    const snapshot = await getRouteAccessContext();
    return toAdminPortalAccess(snapshot);
  },
);

/**
 * Admin-only bootstrap payload for protected admin routes.
 * Route guards alone are not enough — this independently calls requireAdmin.
 */
export const getAdminPortalBootstrap = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async (): Promise<
      { ok: true; notice: string } | { ok: false; error: string }
    > => {
      try {
        await requireAdmin();
        return {
          ok: true,
          notice:
            "Trusted admin session verified. Catalogue CRUD (manga, chapters, genres) is live against Supabase. Uploads and moderation remain deferred.",
        };
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not verify admin access." };
      }
    },
  );
