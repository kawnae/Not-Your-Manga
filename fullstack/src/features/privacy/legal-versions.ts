/**
 * Versioned legal document identifiers recorded at acceptance time.
 * Bump these when publishing a new Terms or Privacy Policy revision.
 * Do not silently treat browsing as acceptance of a new version.
 */
export const TERMS_VERSION = "2026-07-27";
export const PRIVACY_VERSION = "2026-07-27";

export const LEGAL_DOCUMENT_TYPES = ["terms", "privacy"] as const;
export type LegalDocumentType = (typeof LEGAL_DOCUMENT_TYPES)[number];

export const LEGAL_ACQUISITION_CONTEXTS = [
  "signup",
  "onboarding",
  "reconsent",
] as const;
export type LegalAcquisitionContext =
  (typeof LEGAL_ACQUISITION_CONTEXTS)[number];

export function isKnownLegalVersion(
  documentType: LegalDocumentType,
  version: string,
): boolean {
  if (documentType === "terms") return version === TERMS_VERSION;
  return version === PRIVACY_VERSION;
}
