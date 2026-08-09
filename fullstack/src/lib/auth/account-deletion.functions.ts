import { createServerFn } from "@tanstack/react-start";

import {
  ADMIN_ACCOUNT_DELETION_BLOCKED_ERROR,
  canSelfDeleteAccount,
  requiredAalForAccountDeletion,
} from "@/lib/auth/account-deletion.logic";
import { deleteAuthUser } from "@/lib/auth/account-deletion.server";
import {
  listVerifiedTotpFactors,
  requireRecentAuthentication,
  requireUser,
  userHasAdminRole,
} from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";
import { requireAuthMiddleware } from "@/lib/auth/middleware";
import {
  RATE_LIMIT_ERROR,
  assertAuthRateLimit,
} from "@/lib/auth/rate-limit.server";
import { deleteOwnAccountSchema } from "@/lib/auth/schemas";
import { createAdminClient } from "@/lib/supabase/admin.server";
import { createClient } from "@/lib/supabase/server.server";
import {
  captureProfileMediaKeysForDeletion,
  deleteCapturedProfileMedia,
} from "@/features/profile-media/profile-media.server";
import { safeLog } from "@/lib/security/logger.server";

/**
 * Irreversible self-serve account deletion for ordinary users.
 * Admins are blocked (moderation audit RESTRICT + staff policy).
 */
export const deleteOwnAccount = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(deleteOwnAccountSchema)
  .handler(async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const user = await requireUser();
      const isAdmin = await userHasAdminRole(user.id);
      const decision = canSelfDeleteAccount({ isAdmin });
      if (!decision.allowed) {
        return { ok: false, error: ADMIN_ACCOUNT_DELETION_BLOCKED_ERROR };
      }

      const verifiedFactors = await listVerifiedTotpFactors();
      await requireRecentAuthentication({
        requiredAal: requiredAalForAccountDeletion({
          hasVerifiedMfa: verifiedFactors.length > 0,
        }),
      });

      assertAuthRateLimit("account-delete", user.id);

      // Capture private R2 pointers before the profile row cascades away.
      const profileMediaKeys = await captureProfileMediaKeysForDeletion(
        user.id,
      );

      const deleted = await deleteAuthUser(user.id, createAdminClient());
      if (!deleted.ok) {
        return deleted;
      }

      // The identity is already gone. A transient R2 failure must not resurrect
      // it; log the orphan for operator cleanup without exposing object keys.
      await deleteCapturedProfileMedia(profileMediaKeys).catch(() => {
        safeLog("error", {
          event: "account_profile_media_delete_failed",
          stage: "account_delete",
          objectCount: profileMediaKeys.length,
        });
      });

      // Best-effort cookie clear — Auth user is already gone.
      try {
        await createClient().auth.signOut({ scope: "global" });
      } catch {
        // Ignore — session may already be invalid.
      }

      return { ok: true };
    } catch (error) {
      if (error instanceof Error && error.message === "RATE_LIMITED") {
        return { ok: false, error: RATE_LIMIT_ERROR };
      }
      if (isAuthzError(error)) {
        return { ok: false, error: error.message };
      }
      return { ok: false, error: "Could not delete your account." };
    }
  });
