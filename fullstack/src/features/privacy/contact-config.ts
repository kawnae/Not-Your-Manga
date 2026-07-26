import { z } from "zod";

/**
 * Public contact addresses for privacy, support, and copyright.
 * These are not secrets. Missing production values must not silently
 * render fake example addresses.
 */

const emailSchema = z.string().trim().email().max(254);

export type PublicContactConfig = {
  supportEmail: string | null;
  privacyEmail: string | null;
  copyrightEmail: string | null;
  /** True when running a production-like Worker/build without required contacts. */
  missingRequiredInProduction: boolean;
  placeholders: {
    support: string;
    privacy: string;
    copyright: string;
  };
};

function readPublicEmail(name: string): string | null {
  const viteName = `VITE_${name}`;
  const raw =
    process.env[name] ??
    process.env[viteName] ??
    (typeof import.meta !== "undefined"
      ? (import.meta.env as Record<string, string | undefined>)?.[viteName]
      : undefined);
  if (!raw || !raw.trim()) return null;
  const parsed = emailSchema.safeParse(raw);
  return parsed.success ? parsed.data.toLowerCase() : null;
}

function isProductionRuntime(): boolean {
  if (typeof import.meta !== "undefined" && import.meta.env?.PROD === true) {
    return true;
  }
  const nodeEnv = process.env.NODE_ENV;
  if (nodeEnv === "production") return true;
  const appUrl = process.env.APP_URL ?? "";
  return /^https:\/\//i.test(appUrl) && !/localhost|127\.0\.0\.1/i.test(appUrl);
}

export const CONTACT_PLACEHOLDER = {
  support: "[OWNER REVIEW: PUBLIC_SUPPORT_EMAIL]",
  privacy: "[OWNER REVIEW: PUBLIC_PRIVACY_EMAIL]",
  copyright: "[OWNER REVIEW: PUBLIC_COPYRIGHT_EMAIL]",
} as const;

export function getPublicContactConfig(): PublicContactConfig {
  const supportEmail = readPublicEmail("PUBLIC_SUPPORT_EMAIL");
  const privacyEmail = readPublicEmail("PUBLIC_PRIVACY_EMAIL");
  const copyrightEmail = readPublicEmail("PUBLIC_COPYRIGHT_EMAIL");
  const production = isProductionRuntime();
  const missingRequiredInProduction =
    production && (!supportEmail || !privacyEmail || !copyrightEmail);

  return {
    supportEmail,
    privacyEmail,
    copyrightEmail,
    missingRequiredInProduction,
    placeholders: { ...CONTACT_PLACEHOLDER },
  };
}

export function displayContactEmail(
  configured: string | null,
  placeholder: string,
): { email: string | null; display: string; isPlaceholder: boolean } {
  if (configured) {
    return { email: configured, display: configured, isPlaceholder: false };
  }
  return { email: null, display: placeholder, isPlaceholder: true };
}
