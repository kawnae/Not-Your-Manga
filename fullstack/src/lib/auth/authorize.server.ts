/**
 * Server-only authorization helpers.
 * Uses the per-request SSR Supabase client. Never trust browser identity input.
 */

import type { User } from "@supabase/supabase-js";

import {
  isAuthenticationRecent,
  meetsRequiredAal,
} from "@/lib/auth/authorize.logic";
import {
  aalRequiredError,
  authzLookupFailedError,
  forbiddenError,
  recentAuthRequiredError,
  unauthenticatedError,
} from "@/lib/auth/errors";
import { verifiedUserFromGetUserResult } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server.server";

export type VerifiedUser = Pick<User, "id" | "email" | "user_metadata"> & {
  id: string;
};

export type AdminPrincipal = {
  user: VerifiedUser;
  role: "admin";
};

/**
 * Return the server-validated Auth user, or null.
 * Uses getUser() — never getSession().user alone.
 */
export async function optionalUser(): Promise<VerifiedUser | null> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  const user = verifiedUserFromGetUserResult({
    user: data.user,
    error,
  });
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    user_metadata: user.user_metadata,
  };
}

/**
 * Require a validated session user. Fail closed.
 * Never accepts ownership IDs from client input.
 */
export async function requireUser(): Promise<VerifiedUser> {
  const user = await optionalUser();
  if (!user) {
    throw unauthenticatedError();
  }
  return user;
}

/**
 * Check trusted public.user_roles for the current user only.
 * Does not use the admin/secret client. Ignores user_metadata.
 */
export async function userHasAdminRole(userId: string): Promise<boolean> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .maybeSingle();

  if (error) {
    throw authzLookupFailedError();
  }

  return data?.role === "admin";
}

/**
 * Require a trusted administrator role from public.user_roles.
 */
export async function requireAdmin(): Promise<AdminPrincipal> {
  const user = await requireUser();

  // Explicitly ignore metadata / browser hints — roles come only from user_roles.
  void user.user_metadata;

  let isAdmin = false;
  try {
    isAdmin = await userHasAdminRole(user.id);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code: string }).code === "AUTHZ_LOOKUP_FAILED"
    ) {
      throw error;
    }
    throw authzLookupFailedError();
  }

  if (!isAdmin) {
    throw forbiddenError("This account does not have admin access.");
  }

  return { user, role: "admin" };
}

/**
 * Preparation helper for future sensitive actions (not applied to admin UI yet).
 * Uses verified AMR claim timestamps — not JWT iat, not token_refresh.
 */
export async function requireRecentAuthentication(options: {
  maximumAgeSeconds: number;
  requiredAal?: "aal1" | "aal2";
}): Promise<VerifiedUser> {
  const user = await requireUser();
  const supabase = createClient();

  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) {
    throw recentAuthRequiredError();
  }

  const claims = data.claims as Record<string, unknown>;
  const amr = claims.amr;

  if (
    !isAuthenticationRecent({
      amr,
      maximumAgeSeconds: options.maximumAgeSeconds,
    })
  ) {
    throw recentAuthRequiredError();
  }

  if (
    options.requiredAal &&
    !meetsRequiredAal(claims.aal, options.requiredAal)
  ) {
    throw aalRequiredError();
  }

  return user;
}
