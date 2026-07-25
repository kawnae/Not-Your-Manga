import { createServerFn } from "@tanstack/react-start";

import {
  evaluateAdminAalGate,
  evaluatePostAuthMfa,
  getAuthenticatorAssurance,
  listVerifiedTotpFactors,
  requireRecentAuthentication,
  requireUser,
  userHasAdminRole,
} from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";
import { requireAuthMiddleware } from "@/lib/auth/middleware";
import {
  canAdminRemoveVerifiedFactor,
  resolveTotpFriendlyName,
} from "@/lib/auth/mfa.logic";
import {
  RATE_LIMIT_ERROR,
  assertAuthRateLimit,
} from "@/lib/auth/rate-limit.server";
import {
  mfaCancelEnrollmentSchema,
  mfaChallengeSchema,
  mfaEnrollSchema,
  mfaUnenrollSchema,
  mfaVerifySchema,
} from "@/lib/auth/schemas";
import { publicAuthError } from "@/lib/auth/types";
import { createClient } from "@/lib/supabase/server.server";

export type MfaFactorSummary = {
  id: string;
  friendlyName: string | null;
  status: "verified" | "unverified";
  factorType: "totp";
};

export type SecuritySettingsSnapshot = {
  email: string;
  providers: string[];
  currentLevel: "aal1" | "aal2" | null;
  nextLevel: "aal1" | "aal2" | null;
  verifiedFactors: MfaFactorSummary[];
  unverifiedFactors: MfaFactorSummary[];
  isAdmin: boolean;
};

function mapMfaError(error: { message?: string; code?: string }): string {
  return publicAuthError(error);
}

async function listAllTotpFactors(): Promise<{
  verified: MfaFactorSummary[];
  unverified: MfaFactorSummary[];
  allNames: string[];
} | null> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) return null;

  const allTotp =
    data.all?.filter((factor) => factor.factor_type === "totp") ??
    data.totp ??
    [];

  const verified: MfaFactorSummary[] = [];
  const unverified: MfaFactorSummary[] = [];
  const allNames: string[] = [];

  for (const factor of allTotp) {
    const friendlyName = factor.friendly_name ?? null;
    if (friendlyName) allNames.push(friendlyName);
    const summary: MfaFactorSummary = {
      id: factor.id,
      friendlyName,
      status: factor.status === "verified" ? "verified" : "unverified",
      factorType: "totp",
    };
    if (summary.status === "verified") verified.push(summary);
    else unverified.push(summary);
  }

  return { verified, unverified, allNames };
}

export const getSecuritySettings = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async (): Promise<
      | { ok: true; settings: SecuritySettingsSnapshot }
      | { ok: false; error: string }
    > => {
      try {
        const user = await requireUser();
        const supabase = createClient();
        const { data: userData, error: userError } =
          await supabase.auth.getUser();
        if (userError || !userData.user) {
          return { ok: false, error: "You must be signed in to continue." };
        }

        const assurance = await getAuthenticatorAssurance();
        const factors = await listAllTotpFactors();
        if (!factors) {
          return { ok: false, error: "Could not load security settings." };
        }

        const providers = Array.from(
          new Set(
            (userData.user.identities ?? [])
              .map((identity) => identity.provider)
              .filter((provider): provider is string => Boolean(provider)),
          ),
        );

        const isAdmin = await userHasAdminRole(user.id);

        return {
          ok: true,
          settings: {
            email: user.email?.trim() || userData.user.email?.trim() || "",
            providers,
            currentLevel: assurance.currentLevel,
            nextLevel: assurance.nextLevel,
            verifiedFactors: factors.verified,
            unverifiedFactors: factors.unverified,
            isAdmin,
          },
        };
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not load security settings." };
      }
    },
  );

export const getPostAuthMfaDecision = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async (): Promise<
      | { ok: true; decision: "continue" | "challenge" | "enroll" }
      | { ok: false; error: string }
    > => {
      try {
        const user = await requireUser();
        const decision = await evaluatePostAuthMfa(user.id);
        return { ok: true, decision: decision.action };
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not verify multi-factor status." };
      }
    },
  );

export const getAdminAalGate = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async (): Promise<
      | {
          ok: true;
          gate: "ok" | "enroll" | "challenge" | "forbidden";
        }
      | { ok: false; error: string }
    > => {
      try {
        const user = await requireUser();
        const gate = await evaluateAdminAalGate(user.id);
        return { ok: true, gate: gate.status };
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not verify admin access." };
      }
    },
  );

export const getMfaChallengeContext = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async (): Promise<
      | {
          ok: true;
          currentLevel: "aal1" | "aal2" | null;
          factors: MfaFactorSummary[];
        }
      | { ok: false; error: string }
    > => {
      try {
        await requireUser();
        const assurance = await getAuthenticatorAssurance();
        if (assurance.currentLevel === "aal2") {
          return {
            ok: true,
            currentLevel: assurance.currentLevel,
            factors: [],
          };
        }
        const factors = await listVerifiedTotpFactors();
        return {
          ok: true,
          currentLevel: assurance.currentLevel,
          factors,
        };
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not load authenticator challenge." };
      }
    },
  );

export const beginTotpEnrollment = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(mfaEnrollSchema)
  .handler(
    async ({
      data,
    }): Promise<
      | {
          ok: true;
          factorId: string;
          qrCode: string;
          secret: string;
          uri: string;
          friendlyName: string;
        }
      | {
          ok: false;
          error: string;
          code?: "PENDING_ENROLLMENT";
          pendingFactorId?: string;
          pendingFriendlyName?: string | null;
        }
    > => {
      try {
        const user = await requireUser();
        assertAuthRateLimit("mfa-enroll", user.id);
      } catch (error) {
        if (error instanceof Error && error.message === "RATE_LIMITED") {
          return { ok: false, error: RATE_LIMIT_ERROR };
        }
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return {
          ok: false,
          error: "Could not start authenticator enrollment.",
        };
      }

      const factors = await listAllTotpFactors();
      if (!factors) {
        return {
          ok: false,
          error: "Could not start authenticator enrollment.",
        };
      }

      // Only one unverified enrollment at a time — do not create another.
      if (factors.unverified.length > 0) {
        const pending = factors.unverified[0];
        return {
          ok: false,
          error:
            "Finish or cancel the pending authenticator enrollment before adding another.",
          code: "PENDING_ENROLLMENT",
          pendingFactorId: pending.id,
          pendingFriendlyName: pending.friendlyName,
        };
      }

      const friendlyName = resolveTotpFriendlyName({
        requested: data.friendlyName,
        existingNames: factors.allNames,
      });

      const supabase = createClient();
      const { data: enrollData, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName,
      });

      if (error || !enrollData) {
        return {
          ok: false,
          error: error ? mapMfaError(error) : "Could not start enrollment.",
        };
      }

      // Never log qr/secret. Caller must clear client state after verify/cancel.
      return {
        ok: true,
        factorId: enrollData.id,
        qrCode: enrollData.totp.qr_code,
        secret: enrollData.totp.secret,
        uri: enrollData.totp.uri,
        friendlyName,
      };
    },
  );

export const cancelTotpEnrollment = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(mfaCancelEnrollmentSchema)
  .handler(
    async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
      try {
        await requireUser();
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "You must be signed in to continue." };
      }

      const factors = await listAllTotpFactors();
      if (!factors) {
        return { ok: false, error: "Could not cancel enrollment." };
      }

      const pending = factors.unverified.find(
        (factor) => factor.id === data.factorId,
      );
      if (!pending) {
        // Fail closed: never unenroll a verified factor via cancel.
        return {
          ok: false,
          error: "That pending enrollment is no longer available.",
        };
      }

      const supabase = createClient();
      const { error } = await supabase.auth.mfa.unenroll({
        factorId: pending.id,
      });
      if (error) {
        return { ok: false, error: mapMfaError(error) };
      }
      return { ok: true };
    },
  );

export const challengeTotpFactor = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(mfaChallengeSchema)
  .handler(
    async ({
      data,
    }): Promise<
      { ok: true; challengeId: string } | { ok: false; error: string }
    > => {
      try {
        const user = await requireUser();
        assertAuthRateLimit("mfa-challenge", user.id);
      } catch (error) {
        if (error instanceof Error && error.message === "RATE_LIMITED") {
          return { ok: false, error: RATE_LIMIT_ERROR };
        }
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not start verification." };
      }

      const factors = await listAllTotpFactors();
      if (!factors) {
        return { ok: false, error: "Could not start verification." };
      }
      const owned = [...factors.verified, ...factors.unverified].some(
        (factor) => factor.id === data.factorId,
      );
      if (!owned) {
        return {
          ok: false,
          error: "That authenticator is not available for this account.",
        };
      }

      const supabase = createClient();
      const { data: challengeData, error } = await supabase.auth.mfa.challenge({
        factorId: data.factorId,
      });

      if (error || !challengeData) {
        return {
          ok: false,
          error: error ? mapMfaError(error) : "Could not start verification.",
        };
      }

      return { ok: true, challengeId: challengeData.id };
    },
  );

export const verifyTotpFactor = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(mfaVerifySchema)
  .handler(
    async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
      try {
        const user = await requireUser();
        assertAuthRateLimit("mfa-verify", user.id);
      } catch (error) {
        if (error instanceof Error && error.message === "RATE_LIMITED") {
          return { ok: false, error: RATE_LIMIT_ERROR };
        }
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not verify the code." };
      }

      // Factor may be unverified (enrollment) or verified (challenge). Confirm ownership.
      const factors = await listAllTotpFactors();
      if (!factors) {
        return { ok: false, error: "Could not verify the code." };
      }
      const owned = [...factors.verified, ...factors.unverified].some(
        (factor) => factor.id === data.factorId,
      );
      if (!owned) {
        return {
          ok: false,
          error: "That authenticator is not available for this account.",
        };
      }

      const supabase = createClient();
      // OTP remains a string — never coerce to number (leading zeroes).
      const { error } = await supabase.auth.mfa.verify({
        factorId: data.factorId,
        challengeId: data.challengeId,
        code: data.code,
      });

      if (error) {
        return { ok: false, error: mapMfaError(error) };
      }

      return { ok: true };
    },
  );

export const unenrollTotpFactor = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(mfaUnenrollSchema)
  .handler(
    async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
      try {
        const user = await requireUser();
        const isAdmin = await userHasAdminRole(user.id);

        // Admins must be at AAL2 before removing a verified factor.
        await requireRecentAuthentication({
          requiredAal: isAdmin ? "aal2" : "aal1",
        });

        assertAuthRateLimit("mfa-unenroll", user.id);

        // Re-check the live factor list immediately before unenrollment.
        // Never trust a browser-supplied verified-factor count.
        const factors = await listAllTotpFactors();
        if (!factors) {
          return { ok: false, error: "Could not remove the authenticator." };
        }

        const decision = canAdminRemoveVerifiedFactor({
          isAdmin,
          factorId: data.factorId,
          verifiedFactors: factors.verified,
        });

        if (!decision.allowed) {
          if (decision.reason === "final_factor") {
            return {
              ok: false,
              error:
                "Administrators must enroll a replacement authenticator before removing the last one.",
            };
          }
          return {
            ok: false,
            error: "That authenticator is not available for this account.",
          };
        }

        const supabase = createClient();
        const { error } = await supabase.auth.mfa.unenroll({
          factorId: data.factorId,
        });
        if (error) {
          return { ok: false, error: mapMfaError(error) };
        }
        return { ok: true };
      } catch (error) {
        if (error instanceof Error && error.message === "RATE_LIMITED") {
          return { ok: false, error: RATE_LIMIT_ERROR };
        }
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: "Could not remove the authenticator." };
      }
    },
  );
