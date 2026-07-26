import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

import {
  copyrightComplaintSchema,
  deleteAccountSchema,
  exportContainsForbiddenKeys,
  filterOwnedRows,
  recordConsentSchema,
  type PersonalDataExport,
} from "@/features/privacy/privacy.schemas";
import {
  requireRecentAuthentication,
  requireUser,
  userHasAdminRole,
} from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";
import {
  assertAuthRateLimit,
  RATE_LIMIT_ERROR,
} from "@/lib/auth/rate-limit.server";
import { isBenignSignOutError } from "@/lib/auth/session";
import { getRequestId } from "@/lib/security/request-context.server";
import { safeLog } from "@/lib/security/logger.server";
import { publicTurnstileError } from "@/lib/security/turnstile.errors";
import { verifyTurnstileToken } from "@/lib/security/turnstile.server";
import { createAdminClient } from "@/lib/supabase/admin.server";
import { PRIVATE_NO_STORE_HEADERS } from "@/lib/supabase/cache-headers";
import { createClient } from "@/lib/supabase/server.server";

const GENERIC_DELETE_ERROR =
  "Could not delete your account. Please try again later.";
const GENERIC_EXPORT_ERROR =
  "Could not prepare your data export. Please try again later.";
const GENERIC_CONSENT_ERROR =
  "Could not record your acceptance. Please try again.";
const GENERIC_COPYRIGHT_ERROR =
  "Could not submit your report. Please try again later.";
const ADMIN_DELETE_BLOCKED =
  "Administrator accounts cannot be deleted through this settings page. Use the separate controlled administrator process documented for operators.";
const PASSWORD_REQUIRED = "Enter your password to confirm account deletion.";
const PASSWORD_INVALID = "Password verification failed. Please try again.";
const OAUTH_RECENT_AUTH =
  "Sign in again with your provider, then return here within a few minutes to delete your account.";

function applyPrivateNoStoreHeaders() {
  for (const [key, value] of Object.entries(PRIVATE_NO_STORE_HEADERS)) {
    try {
      setResponseHeader(key, value);
    } catch {
      // Outside request context (unit tests).
    }
  }
}

function mapRpcError(message: string | undefined): string | null {
  const text = (message ?? "").toUpperCase();
  if (text.includes("ADMIN_ACCOUNT_DELETION_BLOCKED")) {
    return ADMIN_DELETE_BLOCKED;
  }
  if (text.includes("UNAUTHENTICATED")) {
    return "You must be signed in to continue.";
  }
  return null;
}

async function userHasPasswordIdentity(userId: string): Promise<boolean> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || data.user.id !== userId) return false;
  return (data.user.identities ?? []).some(
    (identity) => identity.provider === "email",
  );
}

async function verifyPasswordForDeletion(
  email: string | null | undefined,
  password: string,
): Promise<boolean> {
  if (!email) return false;
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  return !error;
}

/**
 * Record Terms + Privacy acceptance for the session user.
 * Append-only. Does not accept future versions silently.
 */
export const recordLegalConsent = createServerFn({ method: "POST" })
  .validator(recordConsentSchema)
  .handler(
    async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
      applyPrivateNoStoreHeaders();
      try {
        assertAuthRateLimit("legal-consent", "session");
      } catch {
        return { ok: false, error: RATE_LIMIT_ERROR };
      }

      let user;
      try {
        user = await requireUser();
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message };
        }
        return { ok: false, error: GENERIC_CONSENT_ERROR };
      }

      const supabase = createClient();
      const requestId = getRequestId() ?? null;
      const docs: Array<{
        type: "terms" | "privacy";
        version: string;
      }> = [
        { type: "terms", version: data.acceptedTermsVersion },
        { type: "privacy", version: data.acceptedPrivacyVersion },
      ];

      for (const doc of docs) {
        const { error } = await supabase.rpc("record_own_legal_consent", {
          p_document_type: doc.type,
          p_document_version: doc.version,
          p_acquisition_context: data.acquisitionContext,
          p_request_id: requestId ?? undefined,
        });
        if (error) {
          safeLog("warn", {
            event: "legal_consent_record_failed",
            requestId: requestId ?? undefined,
            documentType: doc.type,
          });
          return { ok: false, error: GENERIC_CONSENT_ERROR };
        }
      }

      safeLog("info", {
        event: "legal_consent_recorded",
        requestId: requestId ?? undefined,
        context: data.acquisitionContext,
        userPresent: Boolean(user.id),
      });
      return { ok: true };
    },
  );

/**
 * Server-side consent recording after signup when a session may be absent
 * lives in consent.server.ts to avoid circular imports with auth.functions.
 */

export const downloadPersonalData = createServerFn({ method: "POST" }).handler(
  async (): Promise<
    | { ok: true; filename: string; export: PersonalDataExport }
    | { ok: false; error: string }
  > => {
    applyPrivateNoStoreHeaders();
    try {
      assertAuthRateLimit("data-export", "session");
    } catch {
      return { ok: false, error: RATE_LIMIT_ERROR };
    }

    let user;
    try {
      user = await requireRecentAuthentication();
    } catch (error) {
      if (isAuthzError(error)) {
        return { ok: false, error: error.message };
      }
      return { ok: false, error: GENERIC_EXPORT_ERROR };
    }

    const supabase = createClient();
    const sessionUserId = user.id;

    const [
      profileResult,
      ratingsResult,
      bookmarksResult,
      progressResult,
      commentsResult,
      consentResult,
    ] = await Promise.all([
      supabase
        .from("profiles")
        .select("username, display_name, created_at, updated_at")
        .eq("id", sessionUserId)
        .maybeSingle(),
      supabase
        .from("ratings")
        .select("user_id, manga_id, rating, created_at, updated_at")
        .eq("user_id", sessionUserId),
      supabase
        .from("bookmarks")
        .select("user_id, manga_id, created_at")
        .eq("user_id", sessionUserId),
      supabase
        .from("reading_progress")
        .select("user_id, chapter_id, last_page_number, completed, updated_at")
        .eq("user_id", sessionUserId),
      supabase
        .from("comments")
        .select(
          "id, user_id, manga_id, chapter_id, body, created_at, updated_at",
        )
        .eq("user_id", sessionUserId),
      supabase
        .from("legal_consent_records")
        .select(
          "document_type, document_version, accepted_at, acquisition_context",
        )
        .eq("user_id", sessionUserId)
        .order("accepted_at", { ascending: true }),
    ]);

    if (
      profileResult.error ||
      ratingsResult.error ||
      bookmarksResult.error ||
      progressResult.error ||
      commentsResult.error ||
      consentResult.error
    ) {
      safeLog("warn", {
        event: "data_export_query_failed",
        requestId: getRequestId(),
      });
      return { ok: false, error: GENERIC_EXPORT_ERROR };
    }

    const ratings = filterOwnedRows(
      (ratingsResult.data ?? []).map((row) => ({
        userId: row.user_id,
        mangaId: row.manga_id,
        rating: row.rating,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      sessionUserId,
    );
    const bookmarks = filterOwnedRows(
      (bookmarksResult.data ?? []).map((row) => ({
        userId: row.user_id,
        mangaId: row.manga_id,
        createdAt: row.created_at,
      })),
      sessionUserId,
    );
    const readingProgress = filterOwnedRows(
      (progressResult.data ?? []).map((row) => ({
        userId: row.user_id,
        chapterId: row.chapter_id,
        lastPageNumber: row.last_page_number,
        completed: row.completed,
        updatedAt: row.updated_at,
      })),
      sessionUserId,
    );
    const comments = filterOwnedRows(
      (commentsResult.data ?? []).map((row) => ({
        userId: row.user_id,
        id: row.id,
        mangaId: row.manga_id,
        chapterId: row.chapter_id,
        body: row.body,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
      sessionUserId,
    );

    const payload: PersonalDataExport = {
      schemaVersion: "1.0",
      exportedAt: new Date().toISOString(),
      account: {
        username: profileResult.data?.username ?? null,
        displayName: profileResult.data?.display_name ?? null,
        email: user.email ?? null,
        profileCreatedAt: profileResult.data?.created_at ?? null,
        profileUpdatedAt: profileResult.data?.updated_at ?? null,
      },
      ratings: ratings.map(({ userId: _u, ...rest }) => rest),
      bookmarks: bookmarks.map(({ userId: _u, ...rest }) => rest),
      readingProgress: readingProgress.map(({ userId: _u, ...rest }) => rest),
      comments: comments.map(({ userId: _u, ...rest }) => rest),
      legalConsent: (consentResult.data ?? []).map((row) => ({
        documentType: row.document_type,
        documentVersion: row.document_version,
        acceptedAt: row.accepted_at,
        acquisitionContext: row.acquisition_context,
      })),
      notificationPreferences: null,
    };

    const forbidden = exportContainsForbiddenKeys(payload);
    if (forbidden.length > 0) {
      safeLog("error", {
        event: "data_export_forbidden_keys",
        requestId: getRequestId(),
        count: forbidden.length,
      });
      return { ok: false, error: GENERIC_EXPORT_ERROR };
    }

    const day = payload.exportedAt.slice(0, 10);
    const filename = `notyourmanga-data-export-${day}.json`;

    safeLog("info", {
      event: "data_export_prepared",
      requestId: getRequestId(),
      sections: {
        ratings: payload.ratings.length,
        bookmarks: payload.bookmarks.length,
        readingProgress: payload.readingProgress.length,
        comments: payload.comments.length,
        legalConsent: payload.legalConsent.length,
      },
    });

    return { ok: true, filename, export: payload };
  },
);

/**
 * Self-service account deletion.
 *
 * Order (schema-driven):
 * 1. Session user only (never trust browser user id)
 * 2. Block administrators
 * 3. Recent interactive authentication
 * 4. Password re-entry for email identities; OAuth-only relies on recent auth
 * 5. Mark deletion in_progress via RPC (idempotent)
 * 6. Delete Auth user via server-only admin client (cascades app PII rows;
 *    nulls catalogue attribution; retains consent rows with user_id null)
 * 7. Mark deletion completed via admin client
 * 8. Clear local session cookies
 *
 * No user-owned R2 objects exist today (avatars not stored). Catalogue R2
 * objects are never deleted here.
 */
export const deleteOwnAccount = createServerFn({ method: "POST" })
  .validator(deleteAccountSchema)
  .handler(
    async ({
      data,
    }): Promise<{ ok: true } | { ok: false; error: string; code?: string }> => {
      applyPrivateNoStoreHeaders();
      const requestId = getRequestId();

      try {
        assertAuthRateLimit("account-deletion", "session");
      } catch {
        return { ok: false, error: RATE_LIMIT_ERROR };
      }

      let user;
      try {
        user = await requireUser();
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message, code: error.code };
        }
        return { ok: false, error: GENERIC_DELETE_ERROR };
      }

      const sessionUserId = user.id;

      let isAdmin = false;
      try {
        isAdmin = await userHasAdminRole(sessionUserId);
      } catch {
        return { ok: false, error: GENERIC_DELETE_ERROR };
      }
      if (isAdmin) {
        safeLog("info", { event: "account_deletion_admin_blocked", requestId });
        return {
          ok: false,
          error: ADMIN_DELETE_BLOCKED,
          code: "ADMIN_ACCOUNT_DELETION_BLOCKED",
        };
      }

      try {
        await requireRecentAuthentication();
      } catch (error) {
        if (isAuthzError(error)) {
          return { ok: false, error: error.message, code: error.code };
        }
        return { ok: false, error: GENERIC_DELETE_ERROR };
      }

      const hasPassword = await userHasPasswordIdentity(sessionUserId);
      if (hasPassword) {
        if (!data.password) {
          return {
            ok: false,
            error: PASSWORD_REQUIRED,
            code: "PASSWORD_REQUIRED",
          };
        }
        const ok = await verifyPasswordForDeletion(user.email, data.password);
        if (!ok) {
          safeLog("info", {
            event: "account_deletion_password_failed",
            requestId,
          });
          return {
            ok: false,
            error: PASSWORD_INVALID,
            code: "PASSWORD_INVALID",
          };
        }
      } else if (data.password) {
        // OAuth-only users should not submit a password / recovery code.
        return {
          ok: false,
          error: OAUTH_RECENT_AUTH,
          code: "OAUTH_REAUTH_REQUIRED",
        };
      }
      // OAuth-only: recent authentication already enforced above.

      const supabase = createClient();
      const { data: deletionId, error: beginError } = await supabase.rpc(
        "begin_own_account_deletion",
        { p_request_id: requestId ?? undefined },
      );

      if (beginError) {
        const mapped = mapRpcError(beginError.message);
        safeLog("warn", { event: "account_deletion_begin_failed", requestId });
        return {
          ok: false,
          error: mapped ?? GENERIC_DELETE_ERROR,
          code: mapped ? "ADMIN_ACCOUNT_DELETION_BLOCKED" : undefined,
        };
      }

      try {
        const admin = createAdminClient();
        const { error: deleteError } =
          await admin.auth.admin.deleteUser(sessionUserId);

        if (deleteError) {
          // Idempotent: user already gone is success.
          const msg = (deleteError.message ?? "").toLowerCase();
          const alreadyGone =
            msg.includes("not found") ||
            msg.includes("user not found") ||
            deleteError.status === 404;
          if (!alreadyGone) {
            safeLog("error", {
              event: "account_deletion_auth_failed",
              requestId,
            });
            return { ok: false, error: GENERIC_DELETE_ERROR };
          }
        }

        if (deletionId) {
          await admin
            .from("account_deletion_requests")
            .update({
              status: "completed",
              completed_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("id", deletionId);
        }
      } catch (error) {
        safeLog("error", {
          event: "account_deletion_partial_failure",
          requestId: requestId ?? undefined,
          stage: "auth_or_complete",
        });
        return { ok: false, error: GENERIC_DELETE_ERROR };
      }

      const { error: signOutError } = await supabase.auth.signOut({
        scope: "global",
      });
      if (signOutError && !isBenignSignOutError(signOutError)) {
        // Auth user is gone; cookie clear best-effort.
        safeLog("warn", {
          event: "account_deletion_signout_soft_fail",
          requestId,
        });
      }

      safeLog("info", { event: "account_deletion_completed", requestId });
      return { ok: true };
    },
  );

export const submitCopyrightComplaint = createServerFn({ method: "POST" })
  .validator(copyrightComplaintSchema)
  .handler(
    async ({ data }): Promise<{ ok: true } | { ok: false; error: string }> => {
      const requestId = getRequestId();
      try {
        assertAuthRateLimit(
          "copyright-complaint",
          data.contactEmail.toLowerCase(),
        );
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

      // Privileged client only — browser roles cannot execute the RPC.
      // Flow: Zod → rate limit → Turnstile → createAdminClient().rpc(...).
      const admin = createAdminClient();
      const { error } = await admin.rpc("submit_copyright_complaint", {
        p_complainant_name: data.complainantName,
        p_contact_email: data.contactEmail.toLowerCase(),
        p_copyrighted_work: data.copyrightedWork,
        p_infringing_material: data.infringingMaterial,
        p_material_url: data.materialUrl,
        p_good_faith: data.goodFaithStatement,
        p_authority: data.authorityStatement,
        p_request_id: requestId ?? undefined,
      });

      if (error) {
        safeLog("warn", { event: "copyright_complaint_failed", requestId });
        return { ok: false, error: GENERIC_COPYRIGHT_ERROR };
      }

      safeLog("info", { event: "copyright_complaint_received", requestId });
      // Generic success — do not echo complaint contents or enumerate accounts.
      return { ok: true };
    },
  );

export const getAccountDeletionEligibility = createServerFn({
  method: "GET",
}).handler(
  async (): Promise<
    | {
        ok: true;
        isAdmin: boolean;
        hasPasswordIdentity: boolean;
        canSelfDelete: boolean;
      }
    | { ok: false; error: string }
  > => {
    applyPrivateNoStoreHeaders();
    try {
      const user = await requireUser();
      const isAdmin = await userHasAdminRole(user.id);
      const hasPasswordIdentity = await userHasPasswordIdentity(user.id);
      return {
        ok: true,
        isAdmin,
        hasPasswordIdentity,
        canSelfDelete: !isAdmin,
      };
    } catch (error) {
      if (isAuthzError(error)) {
        return { ok: false, error: error.message };
      }
      return { ok: false, error: "Could not load account settings." };
    }
  },
);
