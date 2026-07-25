import { createServerFn } from "@tanstack/react-start";

import { requireRecoverySession } from "@/lib/auth/authorize.server";
import { isAuthzError } from "@/lib/auth/errors";

/**
 * Soft gate for the recovery password page.
 * Does not prove recovery by query param — uses verified AMR claims.
 */
export const assertRecoverySession = createServerFn({ method: "GET" }).handler(
  async (): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      await requireRecoverySession();
      return { ok: true };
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
  },
);
