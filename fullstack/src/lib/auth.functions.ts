import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  evaluatePostAuthMfa,
  optionalUser,
  requireUser as requireVerifiedUser,
} from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";
import {
  GENERIC_LOGIN_ERROR,
  GENERIC_SIGNUP_ERROR,
  RATE_LIMIT_ERROR,
  assertAuthRateLimit,
} from "@/lib/auth/rate-limit.server";
import { resolveEmailByUsername } from "@/lib/auth/resolve-username.server";
import { safeReturnPath } from "@/lib/auth/route-access";
import { isBenignSignOutError } from "@/lib/auth/session";
import {
  mapAuthUser,
  publicAuthError,
  type AuthUser,
  type ProfileRow,
} from "@/lib/auth/types";
import {
  looksLikeEmail,
  normalizeUsername,
  parseUsername,
} from "@/lib/auth/username";
import {
  EMAIL_REGISTERED_ERROR,
  isAuthAttemptLimitError,
} from "@/lib/auth/field-rules";
import { authEmailExists } from "@/lib/auth/resolve-email-exists.server";
import { passwordSchema, emailSchema } from "@/lib/auth/schemas";
import { publicTurnstileError } from "@/lib/security/turnstile.errors";
import { verifyTurnstileToken } from "@/lib/security/turnstile.server";
import { turnstileTokenSchema } from "@/lib/security/turnstile.schemas";
import { isDevelopmentRuntime } from "@/lib/security/security-config.server";
import { createAdminClient } from "@/lib/supabase/admin.server";
import { getAppUrl } from "@/lib/supabase/env.server";
import { createClient } from "@/lib/supabase/server.server";

const usernameField = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const parsed = parseUsername(value);
    if (!parsed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Username must be 3–24 characters: a–z, 0–9, underscore (not at the ends).",
      });
      return z.NEVER;
    }
    return parsed;
  });

const signInSchema = z
  .object({
    identifier: z.string().trim().min(1, "Username or email is required."),
    password: z.string().min(1, "Password is required."),
    turnstileToken: turnstileTokenSchema,
    turnstileAction: z.enum(["user_sign_in", "admin_sign_in"]),
  })
  .strict();

const signUpSchema = z
  .object({
    email: emailSchema,
    username: usernameField,
    password: passwordSchema,
    turnstileToken: turnstileTokenSchema,
    turnstileAction: z.literal("sign_up"),
  })
  .strict();

const profileSchema = z.object({
  username: usernameField,
});

const exchangeSchema = z.object({
  code: z.string().min(1),
});

const oauthStartSchema = z.object({
  next: z.string().optional(),
});

const usernameAvailabilitySchema = z.object({
  username: z.string().trim().min(1),
});

async function loadProfile(userId: string): Promise<ProfileRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("username")
    .eq("id", userId)
    .maybeSingle();

  if (error || !data) return null;
  return data as ProfileRow;
}

async function buildAuthUser(user: {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}): Promise<AuthUser> {
  const profile = await loadProfile(user.id);
  return mapAuthUser({
    id: user.id,
    email: user.email,
    profile,
  });
}

export const getCurrentUser = createServerFn({ method: "GET" }).handler(
  async (): Promise<AuthUser | null> => {
    const user = await optionalUser();
    if (!user) return null;
    return buildAuthUser(user);
  },
);

export const requireUser = createServerFn({ method: "GET" }).handler(
  async (): Promise<
    { ok: true; user: AuthUser } | { ok: false; error: string }
  > => {
    try {
      const user = await requireVerifiedUser();
      return { ok: true, user: await buildAuthUser(user) };
    } catch (error) {
      if (isAuthzError(error)) {
        return { ok: false, error: error.message };
      }
      return { ok: false, error: "You must be signed in to continue." };
    }
  },
);

export const checkUsernameAvailability = createServerFn({ method: "POST" })
  .validator(usernameAvailabilitySchema)
  .handler(
    async ({ data }): Promise<{ available: boolean; reason?: string }> => {
      const parsed = parseUsername(data.username);
      if (!parsed) {
        return {
          available: false,
          reason: "That username is not allowed",
        };
      }

      const supabase = createClient();
      const { data: existing, error } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", parsed)
        .maybeSingle();

      if (error) {
        return { available: false, reason: "Could not check username" };
      }

      return { available: !existing };
    },
  );

export const checkEmailAvailability = createServerFn({ method: "POST" })
  .validator(z.object({ email: emailSchema }).strict())
  .handler(
    async ({ data }): Promise<{ available: boolean; reason?: string }> => {
      try {
        assertAuthRateLimit("email-check", data.email);
      } catch {
        return { available: false, reason: RATE_LIMIT_ERROR };
      }

      try {
        const exists = await authEmailExists(data.email);
        if (exists) {
          return { available: false, reason: EMAIL_REGISTERED_ERROR };
        }
        return { available: true };
      } catch (error) {
        console.error("[checkEmailAvailability] lookup failed:", error);
        return { available: false, reason: "Could not check email" };
      }
    },
  );

export const signIn = createServerFn({ method: "POST" })
  .validator(signInSchema)
  .handler(
    async ({
      data,
    }): Promise<
      | {
          ok: true;
          user: AuthUser;
          mfa: "continue" | "challenge" | "enroll";
        }
      | { ok: false; error: string }
    > => {
      const identifier = data.identifier.trim();
      const rateSubject = normalizeUsername(identifier);

      try {
        assertAuthRateLimit("sign-in", rateSubject);
      } catch {
        return { ok: false, error: RATE_LIMIT_ERROR };
      }

      try {
        await verifyTurnstileToken({
          token: data.turnstileToken,
          action: data.turnstileAction,
        });
      } catch (error) {
        return { ok: false, error: publicTurnstileError(error) };
      }

      let email: string | null = null;

      if (looksLikeEmail(identifier)) {
        email = identifier.toLowerCase();
      } else {
        try {
          assertAuthRateLimit("username-resolve", rateSubject);
          email = await resolveEmailByUsername(identifier);
        } catch (error) {
          if (error instanceof Error && error.message === "RATE_LIMITED") {
            return { ok: false, error: RATE_LIMIT_ERROR };
          }
          return { ok: false, error: GENERIC_LOGIN_ERROR };
        }
      }

      if (!email) {
        return { ok: false, error: GENERIC_LOGIN_ERROR };
      }

      const supabase = createClient();
      const { data: sessionData, error } =
        await supabase.auth.signInWithPassword({
          email,
          password: data.password,
        });

      if (error || !sessionData.user) {
        if (error) {
          const mapped = publicAuthError(error);
          if (isAuthAttemptLimitError(mapped)) {
            return { ok: false, error: mapped };
          }
        }
        return { ok: false, error: GENERIC_LOGIN_ERROR };
      }

      const user = await buildAuthUser(sessionData.user);
      let mfa: "continue" | "challenge" | "enroll" = "continue";
      try {
        const decision = await evaluatePostAuthMfa(sessionData.user.id);
        mfa = decision.action;
      } catch {
        mfa = "continue";
      }

      return { ok: true, user, mfa };
    },
  );

export const signUp = createServerFn({ method: "POST" })
  .validator(signUpSchema)
  .handler(
    async ({
      data,
    }): Promise<
      | {
          ok: true;
          user: AuthUser | null;
          needsEmailConfirmation: boolean;
        }
      | { ok: false; error: string }
    > => {
      try {
        assertAuthRateLimit("sign-up", data.email.toLowerCase());
      } catch {
        return { ok: false, error: RATE_LIMIT_ERROR };
      }

      try {
        await verifyTurnstileToken({
          token: data.turnstileToken,
          action: data.turnstileAction,
        });
      } catch (error) {
        return { ok: false, error: publicTurnstileError(error) };
      }

      const supabase = createClient();
      const appUrl = getAppUrl();
      const next = safeReturnPath("/library", "/library");
      const username = data.username;

      // Local/dev with Turnstile test keys: create via Admin API with email
      // already confirmed so we never hit Supabase's confirmation-email rate
      // limit while iterating on the signup form.
      const localSignupBypass =
        isDevelopmentRuntime() && process.env.TURNSTILE_USE_TEST_KEYS === "1";

      if (localSignupBypass) {
        try {
          const admin = createAdminClient();
          const { error: createError } = await admin.auth.admin.createUser({
            email: data.email,
            password: data.password,
            email_confirm: true,
            user_metadata: {
              username,
            },
          });

          if (createError) {
            console.error("[signUp] local admin createUser error:", {
              message: createError.message,
              code: (createError as { code?: string }).code,
              status: (createError as { status?: number }).status,
            });
            const mapped = publicAuthError(createError);
            if (
              mapped.includes("different username") ||
              createError.message?.toLowerCase().includes("username")
            ) {
              return { ok: false, error: GENERIC_SIGNUP_ERROR };
            }
            return { ok: false, error: mapped };
          }

          const { data: sessionData, error: signInError } =
            await supabase.auth.signInWithPassword({
              email: data.email,
              password: data.password,
            });

          if (signInError || !sessionData.user) {
            return {
              ok: false,
              error:
                "Account was created, but automatic sign-in failed. Try signing in.",
            };
          }

          return {
            ok: true,
            user: await buildAuthUser(sessionData.user),
            needsEmailConfirmation: false,
          };
        } catch (error) {
          console.error("[signUp] local bypass failed:", error);
          return {
            ok: false,
            error: "Could not create your account. Please try again.",
          };
        }
      }

      const { data: signUpData, error } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: {
            username,
          },
          emailRedirectTo: `${appUrl}/auth/callback?next=${encodeURIComponent(next)}`,
        },
      });

      if (error) {
        if (process.env.NODE_ENV !== "production") {
          console.error("[signUp] provider error:", {
            message: error.message,
            code: (error as { code?: string }).code,
            status: (error as { status?: number }).status,
          });
        }
        const mapped = publicAuthError(error);
        if (
          mapped.includes("different username") ||
          error.message?.toLowerCase().includes("username")
        ) {
          return { ok: false, error: GENERIC_SIGNUP_ERROR };
        }
        return { ok: false, error: mapped };
      }

      // Identities empty can mean duplicate email with confirmations on
      if (
        signUpData.user &&
        Array.isArray(signUpData.user.identities) &&
        signUpData.user.identities.length === 0
      ) {
        return { ok: false, error: GENERIC_SIGNUP_ERROR };
      }

      const user = signUpData.user
        ? await buildAuthUser(signUpData.user)
        : null;
      const needsEmailConfirmation = !signUpData.session;

      return {
        ok: true,
        user,
        needsEmailConfirmation,
      };
    },
  );

export const signOut = createServerFn({ method: "POST" })
  .validator(
    z
      .object({
        scope: z.enum(["local", "global"]).default("local"),
      })
      .strict(),
  )
  .handler(
    async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
      const supabase = createClient();
      // Explicit scope — ordinary logout is local; global only from security settings.
      const { error } = await supabase.auth.signOut({
        scope: data.scope,
      });

      // Cookie clearances from setAll still apply; treat missing sessions as success.
      if (error && !isBenignSignOutError(error)) {
        return { ok: false, error: publicAuthError(error) };
      }

      return { ok: true };
    },
  );

export const updateCurrentUserProfile = createServerFn({ method: "POST" })
  .validator(profileSchema)
  .handler(
    async ({
      data,
    }): Promise<
      { ok: true; user: AuthUser } | { ok: false; error: string }
    > => {
      let authUser;
      try {
        authUser = await requireVerifiedUser();
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        throw error;
      }

      const supabase = createClient();

      const { data: updated, error } = await supabase
        .from("profiles")
        .update({
          username: data.username,
        })
        .eq("id", authUser.id)
        .select("username")
        .maybeSingle();

      if (error) {
        if (error.code === "23505") {
          return {
            ok: false,
            error: "That username is already taken.",
          };
        }
        return {
          ok: false,
          error: "Could not update your profile. Please try again.",
        };
      }

      if (!updated) {
        return {
          ok: false,
          error: "Could not update your profile. Please try again.",
        };
      }

      return {
        ok: true,
        user: mapAuthUser({
          id: authUser.id,
          email: authUser.email,
          profile: updated as ProfileRow,
        }),
      };
    },
  );

export const exchangeAuthCode = createServerFn({ method: "POST" })
  .validator(exchangeSchema)
  .handler(
    async ({
      data,
    }): Promise<
      { ok: true; user: AuthUser } | { ok: false; error: string }
    > => {
      const code = data.code.trim();
      if (!code) {
        return {
          ok: false,
          error: "Could not complete sign-in. The link may have expired.",
        };
      }

      const supabase = createClient();
      // Exchange once; do not log the authorization code or tokens.
      const { data: sessionData, error } =
        await supabase.auth.exchangeCodeForSession(code);

      if (error || !sessionData.user) {
        return {
          ok: false,
          error: "Could not complete sign-in. The link may have expired.",
        };
      }

      return { ok: true, user: await buildAuthUser(sessionData.user) };
    },
  );

export const startGoogleOAuth = createServerFn({ method: "POST" })
  .validator(oauthStartSchema)
  .handler(
    async ({
      data,
    }): Promise<{ ok: true; url: string } | { ok: false; error: string }> => {
      try {
        assertAuthRateLimit("oauth-google", "google");
      } catch {
        return { ok: false, error: RATE_LIMIT_ERROR };
      }

      const next = safeReturnPath(data.next, "/library");
      const appUrl = getAppUrl();
      const redirectTo = `${appUrl}/auth/callback?next=${encodeURIComponent(next)}`;

      const supabase = createClient();
      const { data: oauthData, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });

      if (error || !oauthData.url) {
        return {
          ok: false,
          error: "Could not start Google sign-in. Please try again.",
        };
      }

      return { ok: true, url: oauthData.url };
    },
  );
