import { z } from "zod";

import { turnstileFieldSchema } from "../security/turnstile.schemas.ts";

/** Normalized email — never accept user ID, role, AAL, or tokens. */
export const emailSchema = z
  .string()
  .trim()
  .max(320, "Enter a valid email address.")
  .email("Enter a valid email address.")
  .transform((value) => value.toLowerCase());

/** OTP codes stay strings so leading zeroes are preserved. */
export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit authenticator code.");

export const factorIdSchema = z
  .string()
  .trim()
  .min(1, "Authenticator factor is required.")
  .max(128, "Authenticator factor is invalid.");

export const challengeIdSchema = z
  .string()
  .trim()
  .min(1, "Challenge is required.")
  .max(128, "Challenge is invalid.");

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters.")
  .max(72, "Password must be at most 72 characters.");

export const resendConfirmationSchema = z
  .object({
    email: emailSchema,
    turnstileToken: turnstileFieldSchema.shape.turnstileToken,
    turnstileAction: z.literal("resend_confirmation"),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
    turnstileToken: turnstileFieldSchema.shape.turnstileToken,
    turnstileAction: z.literal("forgot_password"),
  })
  .strict();

export const updateRecoveryPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const mfaEnrollSchema = z
  .object({
    friendlyName: z
      .string()
      .trim()
      .max(64, "Name must be at most 64 characters.")
      .optional(),
  })
  .strict();

export const mfaChallengeSchema = z
  .object({
    factorId: factorIdSchema,
  })
  .strict();

export const mfaVerifySchema = z
  .object({
    factorId: factorIdSchema,
    challengeId: challengeIdSchema,
    code: otpCodeSchema,
  })
  .strict();

export const mfaUnenrollSchema = z
  .object({
    factorId: factorIdSchema,
  })
  .strict();

export const mfaCancelEnrollmentSchema = z
  .object({
    factorId: factorIdSchema,
  })
  .strict();

/** Exact confirm phrase required for self-serve account deletion. */
export const ACCOUNT_DELETE_CONFIRM_PHRASE = "DELETE" as const;

export const deleteOwnAccountSchema = z
  .object({
    confirmPhrase: z.literal(ACCOUNT_DELETE_CONFIRM_PHRASE),
  })
  .strict();

/** Purpose-specific destinations — not a broad /auth/* allow-list. */
export const mfaNextPathSchema = z.string().trim().max(512).optional();

export const signOutScopeSchema = z
  .object({
    scope: z.enum(["local", "global"]).default("local"),
  })
  .strict();
