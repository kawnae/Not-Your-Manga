import { createServerFn } from "@tanstack/react-start";

import { optionalUser, userHasAdminRole } from "@/lib/auth/authorize.server";
import {
  resolveRouteAccessState,
  SIGNED_OUT_ROUTE_ACCESS,
  type RouteAccessSnapshot,
} from "@/lib/auth/route-access";
import { mapAuthUser, type ProfileRow } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server.server";

async function loadOwnProfile(userId: string): Promise<ProfileRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("username, display_name")
    .eq("id", userId)
    .maybeSingle();

  // Fail closed: missing or errored profile → incomplete profile routing.
  if (error || !data) return null;
  return data as ProfileRow;
}

/**
 * Minimum validated route-access context for layouts and beforeLoad.
 * Uses the SSR cookie client only — never the service-role admin client.
 * Missing admin role is not an error. Lookup failures fail closed (non-admin).
 */
export const getRouteAccessContext = createServerFn({ method: "GET" }).handler(
  async (): Promise<RouteAccessSnapshot> => {
    const verified = await optionalUser();
    if (!verified) {
      return SIGNED_OUT_ROUTE_ACCESS;
    }

    // Explicitly ignore metadata roles / browser hints.
    void verified.user_metadata;

    const profile = await loadOwnProfile(verified.id);
    const user = mapAuthUser({
      id: verified.id,
      email: verified.email,
      profile,
      userMetadata: verified.user_metadata,
    });

    let admin = false;
    try {
      admin = await userHasAdminRole(verified.id);
    } catch {
      // Fail closed: never elevate on role lookup failure.
      admin = false;
    }

    const state = resolveRouteAccessState({
      authenticated: true,
      profileComplete: user.profileComplete,
      admin,
    });

    return {
      state,
      authenticated: true,
      profileComplete: user.profileComplete,
      admin,
      user,
    };
  },
);
