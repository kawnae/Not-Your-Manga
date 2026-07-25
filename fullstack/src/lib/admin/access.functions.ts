import { createServerFn } from "@tanstack/react-start";

import {
  toAdminPortalAccess,
  type AdminPortalAccess,
} from "@/lib/admin/access.logic";
import {
  evaluateAdminAalGate,
  requireAdmin,
  requireUser,
} from "@/lib/auth/authorize.server";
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
 * Route guards alone are not enough — this independently calls requireAdmin (AAL2).
 * Maps MFA enrollment / challenge needs to structured codes for redirects.
 */
export const getAdminPortalBootstrap = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async (): Promise<
      | { ok: true; notice: string }
      | {
          ok: false;
          error: string;
          code?: "AAL_REQUIRED" | "MFA_ENROLLMENT_REQUIRED" | "FORBIDDEN";
        }
    > => {
      try {
        const user = await requireUser();
        const gate = await evaluateAdminAalGate(user.id);
        if (gate.status === "enroll") {
          return {
            ok: false,
            error:
              "Administrator accounts must enroll multi-factor authentication.",
            code: "MFA_ENROLLMENT_REQUIRED",
          };
        }
        if (gate.status === "challenge") {
          return {
            ok: false,
            error: "Multi-factor authentication is required to continue.",
            code: "AAL_REQUIRED",
          };
        }
        if (gate.status === "forbidden") {
          return {
            ok: false,
            error: "This account does not have admin access.",
            code: "FORBIDDEN",
          };
        }

        await requireAdmin();
        return {
          ok: true,
          notice:
            "Trusted admin session verified at AAL2. Catalogue CRUD (manga, chapters, genres) is live against Supabase. Uploads and moderation remain deferred.",
        };
      } catch (error) {
        if (isAuthzError(error)) {
          if (error.code === "AAL_REQUIRED") {
            return {
              ok: false,
              error: error.message,
              code: error.message.toLowerCase().includes("enroll")
                ? "MFA_ENROLLMENT_REQUIRED"
                : "AAL_REQUIRED",
            };
          }
          return {
            ok: false,
            error: error.message,
            code: error.code === "FORBIDDEN" ? "FORBIDDEN" : undefined,
          };
        }
        return { ok: false, error: "Could not verify admin access." };
      }
    },
  );
