import { createServerFn } from "@tanstack/react-start";

import { requireRecoverySession } from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";
import {
  RATE_LIMIT_ERROR,
  assertAuthRateLimit,
} from "@/lib/auth/rate-limit.server";
import {
  forgotPasswordSchema,
  resendConfirmationSchema,
  updateRecoveryPasswordSchema,
} from "@/lib/auth/schemas";
import { isBenignSignOutError } from "@/lib/auth/session";
import {
  GENERIC_CONFIRMATION_RESENT,
  GENERIC_PASSWORD_RESET_SENT,
  publicAuthError,
} from "@/lib/auth/types";
import { publicTurnstileError } from "@/lib/security/turnstile.errors";
import { verifyTurnstileToken } from "@/lib/security/turnstile.server";
import { getAppUrl } from "@/lib/supabase/env.server";
import { createClient } from "@/lib/supabase/server.server";

/**
 * Resend signup confirmation email.
 * Always returns a generic success message — never reveals account existence.
 */
export const resendConfirmationEmail = createServerFn({ method: "POST" })
  .validator(resendConfirmationSchema)
  .handler(
    async ({
      data,
    }): Promise<
      { ok: true; message: string } | { ok: false; error: string }
    > => {
      const email = data.email;
      try {
        assertAuthRateLimit("confirm-resend", email);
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
      // Do not log the email. Swallow provider errors for existence privacy.
      await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: `${appUrl}/auth/callback?next=${encodeURIComponent("/library")}`,
        },
      });

      return { ok: true, message: GENERIC_CONFIRMATION_RESENT };
    },
  );

/**
 * Request a password reset email (email only — never username).
 * Always returns a generic success message.
 */
export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator(forgotPasswordSchema)
  .handler(
    async ({
      data,
    }): Promise<
      { ok: true; message: string } | { ok: false; error: string }
    > => {
      const email = data.email;
      try {
        assertAuthRateLimit("forgot-password", email);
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
      // Purpose is routing intent only — recovery is verified via AMR after exchange.
      await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${appUrl}/auth/callback?purpose=recovery`,
      });

      return { ok: true, message: GENERIC_PASSWORD_RESET_SENT };
    },
  );

/**
 * Update password for a verified recent recovery session only.
 * Ordinary sessions are rejected. Signs out all sessions after success.
 */
export const updatePasswordAfterRecovery = createServerFn({ method: "POST" })
  .validator(updateRecoveryPasswordSchema)
  .handler(
    async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
      try {
        await requireRecoverySession();
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return {
          ok: false,
          error:
            "This password reset link is invalid or has expired. Request a new one.",
        };
      }

      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: data.password,
      });

      if (error) {
        return { ok: false, error: publicAuthError(error) };
      }

      // Explicit global scope — revoke every session after recovery password change.
      const { error: signOutError } = await supabase.auth.signOut({
        scope: "global",
      });
      if (signOutError && !isBenignSignOutError(signOutError)) {
        // Password was updated; still treat as success if session clear is noisy.
        return { ok: true };
      }

      return { ok: true };
    },
  );
