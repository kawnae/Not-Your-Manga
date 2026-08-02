/**
 * Auth account deletion adapter around Supabase Admin Auth.
 * Exports are mock-friendly for unit tests.
 */

import { safeLog } from "../security/logger.server.ts";

export type AccountDeletionAdminClient = {
  auth: {
    admin: {
      deleteUser: (userId: string) => Promise<{
        data: { user: unknown } | null;
        error: { message: string } | null;
      }>;
    };
  };
};

/**
 * Permanently delete an Auth user. Cascades public.profiles and owned rows.
 * Catalogue attribution columns use ON DELETE SET NULL.
 */
export async function deleteAuthUser(
  userId: string,
  adminClient: AccountDeletionAdminClient,
  requestId?: string | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await adminClient.auth.admin.deleteUser(userId);

  if (error) {
    safeLog("error", {
      event: "account_delete_failed",
      requestId: requestId ?? undefined,
      providerCode: error.message.slice(0, 80),
    });
    return { ok: false, error: "Could not delete your account." };
  }

  safeLog("info", {
    event: "account_deleted",
    requestId: requestId ?? undefined,
  });

  return { ok: true };
}
