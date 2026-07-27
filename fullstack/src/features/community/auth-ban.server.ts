/**
 * Auth ban adapter around Supabase Admin Auth.
 *
 * Product sanction source of truth is public.user_moderation_status.
 * Auth ban_duration is a secondary enforcement signal.
 *
 * Permanent ban duration uses '876000h' (100 years in hours) — Auth expects a
 * duration string, not a boolean. Unban uses 'none'.
 *
 * Exports are mock-friendly for unit tests.
 */

import { safeLog } from "../../lib/security/logger.server.ts";

/** 100 years in hours — Auth has no true permanent flag. */
export const PERMANENT_BAN_DURATION = "876000h" as const;
export const UNBAN_DURATION = "none" as const;

export type AuthBanAdminClient = {
  auth: {
    admin: {
      updateUserById: (
        userId: string,
        attrs: { ban_duration: string },
      ) => Promise<{
        data: { user: unknown } | null;
        error: { message: string } | null;
      }>;
      signOut?: (
        userId: string,
        scope?: "global" | "local" | "others",
      ) => Promise<{ error: { message: string } | null }>;
    };
  };
};

export type SetAuthBanInput = {
  userId: string;
  /** '876000h' for permanent product bans; 'none' to clear. */
  banDuration: typeof PERMANENT_BAN_DURATION | typeof UNBAN_DURATION;
  requestId?: string | null;
};

/**
 * Update Auth ban_duration and best-effort revoke sessions.
 * Does not throw on signOut failure — ban state is the critical path.
 */
export async function setAuthBanDuration(
  input: SetAuthBanInput,
  adminClient: AuthBanAdminClient,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { userId, banDuration, requestId } = input;

  const { error } = await adminClient.auth.admin.updateUserById(userId, {
    ban_duration: banDuration,
  });

  if (error) {
    safeLog("error", {
      event: "auth_ban_update_failed",
      requestId: requestId ?? undefined,
      stage: banDuration === UNBAN_DURATION ? "unban" : "ban",
      providerCode: error.message.slice(0, 80),
    });
    return { ok: false, error: "Could not update authentication ban state." };
  }

  safeLog("info", {
    event: "auth_ban_updated",
    requestId: requestId ?? undefined,
    stage: banDuration === UNBAN_DURATION ? "unban" : "ban",
  });

  if (typeof adminClient.auth.admin.signOut === "function") {
    try {
      const { error: signOutError } = await adminClient.auth.admin.signOut(
        userId,
        "global",
      );
      if (signOutError) {
        safeLog("warn", {
          event: "auth_ban_signout_failed",
          requestId: requestId ?? undefined,
          providerCode: signOutError.message.slice(0, 80),
        });
      }
    } catch {
      safeLog("warn", {
        event: "auth_ban_signout_unavailable",
        requestId: requestId ?? undefined,
      });
    }
  }

  return { ok: true };
}

export async function applyPermanentAuthBan(
  userId: string,
  adminClient: AuthBanAdminClient,
  requestId?: string | null,
) {
  return setAuthBanDuration(
    { userId, banDuration: PERMANENT_BAN_DURATION, requestId },
    adminClient,
  );
}

export async function clearAuthBan(
  userId: string,
  adminClient: AuthBanAdminClient,
  requestId?: string | null,
) {
  return setAuthBanDuration(
    { userId, banDuration: UNBAN_DURATION, requestId },
    adminClient,
  );
}
