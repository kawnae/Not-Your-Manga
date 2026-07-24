import { createServerFn } from "@tanstack/react-start";

import type { AdminPortalAccess } from "@/lib/admin/access.logic";
import {
  optionalUser,
  requireAdmin,
  userHasAdminRole,
} from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";
import { requireAuthMiddleware } from "@/lib/auth/middleware";
import { mapAuthUser, type AuthUser, type ProfileRow } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server.server";

export type { AdminPortalAccess };

async function loadProfile(userId: string): Promise<ProfileRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) return null;
  return data as ProfileRow;
}

async function toAuthUser(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<AuthUser> {
  const profile = await loadProfile(user.id);
  return mapAuthUser({
    id: user.id,
    email: user.email,
    profile,
    userMetadata: user.user_metadata,
  });
}

/**
 * Server-validated admin portal access for route beforeLoad.
 * Independently checks trusted user_roles — not metadata or preview flags.
 */
export const getAdminPortalAccess = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminPortalAccess> => {
    const user = await optionalUser();
    if (!user) {
      return { status: "signed_out" };
    }

    const authUser = await toAuthUser(user);

    try {
      const isAdmin = await userHasAdminRole(user.id);
      if (!isAdmin) {
        return { status: "forbidden", user: authUser };
      }
      return { status: "admin", user: authUser };
    } catch {
      return { status: "forbidden", user: authUser };
    }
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
            "Trusted admin session verified. Catalog mutations remain fixture-only until later tasks.",
        };
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not verify admin access." };
      }
    },
  );
