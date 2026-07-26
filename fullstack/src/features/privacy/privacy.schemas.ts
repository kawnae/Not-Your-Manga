import { z } from "zod";

import {
  LEGAL_ACQUISITION_CONTEXTS,
  LEGAL_DOCUMENT_TYPES,
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "./legal-versions.ts";
import { turnstileTokenSchema } from "../../lib/security/turnstile.schemas.ts";

export const recordConsentSchema = z
  .object({
    acquisitionContext: z.enum(LEGAL_ACQUISITION_CONTEXTS),
    acceptedTermsVersion: z.literal(TERMS_VERSION),
    acceptedPrivacyVersion: z.literal(PRIVACY_VERSION),
  })
  .strict();

export const signUpConsentFieldsSchema = z
  .object({
    acceptedTerms: z.literal(true, {
      errorMap: () => ({
        message: "You must accept the Terms of Service to create an account.",
      }),
    }),
    acceptedPrivacy: z.literal(true, {
      errorMap: () => ({
        message: "You must accept the Privacy Policy to create an account.",
      }),
    }),
    acceptedTermsVersion: z.literal(TERMS_VERSION),
    acceptedPrivacyVersion: z.literal(PRIVACY_VERSION),
  })
  .strict();

export const deleteAccountSchema = z
  .object({
    confirmation: z.literal("DELETE", {
      errorMap: () => ({
        message: "Type DELETE to confirm account deletion.",
      }),
    }),
    password: z.string().min(1).optional(),
  })
  .strict();

export const copyrightComplaintSchema = z
  .object({
    complainantName: z
      .string()
      .trim()
      .min(1, "Name is required.")
      .max(120, "Name is too long."),
    contactEmail: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254),
    copyrightedWork: z
      .string()
      .trim()
      .min(1, "Identify the copyrighted work.")
      .max(2000),
    infringingMaterial: z
      .string()
      .trim()
      .min(1, "Identify the allegedly infringing material.")
      .max(2000),
    materialUrl: z
      .string()
      .trim()
      .url("Enter a valid URL.")
      .max(2048)
      .refine((value) => {
        try {
          const parsed = new URL(value);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      }, "Only http(s) URLs are accepted."),
    goodFaithStatement: z.literal(true, {
      errorMap: () => ({
        message: "You must confirm the good-faith statement.",
      }),
    }),
    authorityStatement: z.literal(true, {
      errorMap: () => ({
        message: "You must confirm the accuracy and authority statement.",
      }),
    }),
    turnstileToken: turnstileTokenSchema,
    turnstileAction: z.literal("copyright_complaint"),
  })
  .strict();

export type PersonalDataExport = {
  schemaVersion: "1.0";
  exportedAt: string;
  account: {
    username: string | null;
    displayName: string | null;
    email: string | null;
    profileCreatedAt: string | null;
    profileUpdatedAt: string | null;
  };
  ratings: Array<{
    mangaId: string;
    rating: number;
    createdAt: string;
    updatedAt: string;
  }>;
  bookmarks: Array<{
    mangaId: string;
    createdAt: string;
  }>;
  readingProgress: Array<{
    chapterId: string;
    lastPageNumber: number;
    completed: boolean;
    updatedAt: string;
  }>;
  comments: Array<{
    id: string;
    mangaId: string | null;
    chapterId: string | null;
    body: string;
    createdAt: string;
    updatedAt: string;
  }>;
  legalConsent: Array<{
    documentType: (typeof LEGAL_DOCUMENT_TYPES)[number] | string;
    documentVersion: string;
    acceptedAt: string;
    acquisitionContext: string;
  }>;
  notificationPreferences: null;
};

/** Secret-like keys that must never appear in an export payload. */
export const EXPORT_FORBIDDEN_KEYS = [
  "password",
  "password_hash",
  "encrypted_password",
  "access_token",
  "refresh_token",
  "token",
  "secret",
  "mfa",
  "totp",
  "factor",
  "service_role",
  "r2_",
  "signed_url",
  "turnstile",
] as const;

export function exportContainsForbiddenKeys(
  value: unknown,
  path = "",
): string[] {
  const hits: string[] = [];
  if (value === null || value === undefined) return hits;
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      hits.push(...exportContainsForbiddenKeys(item, `${path}[${index}]`));
    });
    return hits;
  }
  if (typeof value !== "object") return hits;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const lower = key.toLowerCase();
    const nextPath = path ? `${path}.${key}` : key;
    if (
      EXPORT_FORBIDDEN_KEYS.some(
        (forbidden) =>
          lower === forbidden ||
          lower.includes(forbidden) ||
          lower.startsWith(forbidden),
      )
    ) {
      hits.push(nextPath);
    }
    hits.push(...exportContainsForbiddenKeys(child, nextPath));
  }
  return hits;
}

/**
 * Pure ownership filter used by export tests.
 * Ensures only rows matching the session user ID are retained.
 */
export function filterOwnedRows<T extends { userId: string }>(
  rows: T[],
  sessionUserId: string,
): T[] {
  return rows.filter((row) => row.userId === sessionUserId);
}
