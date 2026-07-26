import {
  PRIVACY_VERSION,
  TERMS_VERSION,
  type LegalAcquisitionContext,
} from "@/features/privacy/legal-versions";
import { getRequestId } from "@/lib/security/request-context.server";
import { safeLog } from "@/lib/security/logger.server";
import { createAdminClient } from "@/lib/supabase/admin.server";

/**
 * Record Terms + Privacy acceptance for a known Auth user id from the server.
 * Used after signup when a browser session may not yet exist.
 * Never accepts a browser-supplied user id — callers must pass Auth signup output only.
 */
export async function recordLegalConsentForUserId(input: {
  userId: string;
  acquisitionContext: LegalAcquisitionContext;
  termsVersion?: string;
  privacyVersion?: string;
}): Promise<void> {
  const admin = createAdminClient();
  const requestId = getRequestId() ?? null;
  const termsVersion = input.termsVersion ?? TERMS_VERSION;
  const privacyVersion = input.privacyVersion ?? PRIVACY_VERSION;

  for (const doc of [
    { type: "terms", version: termsVersion },
    { type: "privacy", version: privacyVersion },
  ] as const) {
    const { error } = await admin.from("legal_consent_records").insert({
      user_id: input.userId,
      document_type: doc.type,
      document_version: doc.version,
      acquisition_context: input.acquisitionContext,
      request_id: requestId,
    });
    if (error) {
      safeLog("warn", {
        event: "legal_consent_admin_insert_failed",
        requestId: requestId ?? undefined,
        documentType: doc.type,
      });
      throw new Error("CONSENT_RECORD_FAILED");
    }
  }
}
