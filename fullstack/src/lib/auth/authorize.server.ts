/**
 * Server-only authorization helpers.
 * Uses the per-request SSR Supabase client. Never trust browser identity input.
 */

import type { User } from "@supabase/supabase-js";

import {
  decideAdminAalGate,
  decidePostAuthMfa,
  isAuthenticationRecent,
  isRecoveryAuthenticationRecent,
  meetsRequiredAal,
  RECENT_AUTH_MAX_AGE_SECONDS,
  RECOVERY_SESSION_MAX_AGE_SECONDS,
  type AdminAalGate,
  type PostAuthMfaDecision,
} from "@/lib/auth/authorize.logic";
import {
  aalRequiredError,
  authzLookupFailedError,
  forbiddenError,
  recentAuthRequiredError,
  recoverySessionRequiredError,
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

export type AuthenticatorAssurance = {
  currentLevel: "aal1" | "aal2" | null;
  nextLevel: "aal1" | "aal2" | null;
  amr: unknown;
};

export type VerifiedTotpFactor = {
  id: string;
  friendlyName: string | null;
  status: "verified";
  factorType: "totp";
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

async function readClaims(): Promise<Record<string, unknown> | null> {
  const supabase = createClient();
  // getClaims() validates the JWT. Prefer an access token obtained without
  // reading session.user (which would trigger the insecure-session warning).
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) return null;

  const { data, error } = await supabase.auth.getClaims(accessToken);
  if (error || !data?.claims) return null;
  return data.claims as Record<string, unknown>;
}

function normalizeAal(value: unknown): "aal1" | "aal2" | null {
  if (typeof value !== "string") return null;
  const lower = value.toLowerCase();
  if (lower === "aal1" || lower === "aal2") return lower;
  return null;
}

/**
 * Verified authenticator assurance from getClaims() + getUser().
 *
 * Do NOT call mfa.getAuthenticatorAssuranceLevel() without a JWT: that path
 * uses getSession() and reads session.user.factors, which triggers Supabase's
 * insecure-session warning and trusts cookie storage for identity.
 */
export async function getAuthenticatorAssurance(): Promise<AuthenticatorAssurance> {
  const supabase = createClient();
  const claims = await readClaims();
  const amr = claims?.amr ?? null;
  const currentLevel = normalizeAal(claims?.aal);

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) {
    return {
      currentLevel,
      nextLevel: currentLevel,
      amr,
    };
  }

  const verifiedFactors =
    userData.user.factors?.filter((factor) => factor.status === "verified") ??
    [];
  const nextLevel: "aal1" | "aal2" | null =
    verifiedFactors.length > 0 ? "aal2" : currentLevel;

  return {
    currentLevel,
    nextLevel,
    amr,
  };
}

export async function listVerifiedTotpFactors(): Promise<VerifiedTotpFactor[]> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) return [];

  const verified =
    data.totp ?? data.all?.filter((f) => f.factor_type === "totp") ?? [];
  return verified
    .filter((factor) => factor.status === "verified")
    .map((factor) => ({
      id: factor.id,
      friendlyName: factor.friendly_name ?? null,
      status: "verified" as const,
      factorType: "totp" as const,
    }));
}

export async function evaluatePostAuthMfa(
  userId: string,
): Promise<PostAuthMfaDecision> {
  const [isAdmin, assurance, factors] = await Promise.all([
    userHasAdminRole(userId),
    getAuthenticatorAssurance(),
    listVerifiedTotpFactors(),
  ]);

  return decidePostAuthMfa({
    isAdmin,
    currentLevel: assurance.currentLevel,
    nextLevel: assurance.nextLevel,
    verifiedFactorCount: factors.length,
  });
}

export async function evaluateAdminAalGate(
  userId: string,
): Promise<AdminAalGate> {
  let isAdmin = false;
  try {
    isAdmin = await userHasAdminRole(userId);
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

  if (!isAdmin) return { status: "forbidden" };

  const [assurance, factors] = await Promise.all([
    getAuthenticatorAssurance(),
    listVerifiedTotpFactors(),
  ]);

  return decideAdminAalGate({
    isAdmin: true,
    currentLevel: assurance.currentLevel,
    verifiedFactorCount: factors.length,
  });
}

/**
 * Require a trusted administrator role from public.user_roles AND AAL2.
 * Admins without MFA or at AAL1 receive AAL_REQUIRED (route layer maps to enroll/challenge).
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

  const gate = await evaluateAdminAalGate(user.id);
  if (gate.status !== "ok") {
    throw aalRequiredError(
      gate.status === "enroll"
        ? "Administrator accounts must enroll multi-factor authentication."
        : "Multi-factor authentication is required to continue.",
    );
  }

  return { user, role: "admin" };
}

/**
 * Alias for explicit call sites that document AAL2 requirement.
 */
export async function requireAdminAal2(): Promise<AdminPrincipal> {
  return requireAdmin();
}

/**
 * Require a recent password-recovery session (AMR method "recovery").
 * Ordinary signed-in sessions fail closed.
 */
export async function requireRecoverySession(): Promise<VerifiedUser> {
  const user = await requireUser();
  const claims = await readClaims();
  if (!claims) {
    throw recoverySessionRequiredError();
  }

  if (
    !isRecoveryAuthenticationRecent({
      amr: claims.amr,
      maximumAgeSeconds: RECOVERY_SESSION_MAX_AGE_SECONDS,
    })
  ) {
    throw recoverySessionRequiredError();
  }

  return user;
}

/**
 * Require recent interactive authentication (not token_refresh).
 * Used for factor removal and other sensitive security settings.
 */
export async function requireRecentAuthentication(options?: {
  maximumAgeSeconds?: number;
  requiredAal?: "aal1" | "aal2";
}): Promise<VerifiedUser> {
  const user = await requireUser();
  const claims = await readClaims();
  if (!claims) {
    throw recentAuthRequiredError();
  }

  const maximumAgeSeconds =
    options?.maximumAgeSeconds ?? RECENT_AUTH_MAX_AGE_SECONDS;

  if (
    !isAuthenticationRecent({
      amr: claims.amr,
      maximumAgeSeconds,
    })
  ) {
    throw recentAuthRequiredError();
  }

  if (
    options?.requiredAal &&
    !meetsRequiredAal(claims.aal, options.requiredAal)
  ) {
    throw aalRequiredError();
  }

  return user;
}
