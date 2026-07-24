import { createServerFn } from "@tanstack/react-start";

import { getCurrentUser } from "@/lib/auth.functions";
import type { AuthUser } from "@/lib/auth/types";
import { isAdminUiPreviewEnabled } from "@/lib/admin/preview.server";

export type AdminPreviewAccess = {
  previewEnabled: boolean;
  user: AuthUser | null;
};

/**
 * Preview gate status for admin UI routes.
 * Does not grant trusted admin privileges.
 */
export const getAdminPreviewAccess = createServerFn({ method: "GET" }).handler(
  async (): Promise<AdminPreviewAccess> => {
    const previewEnabled = isAdminUiPreviewEnabled();
    if (!previewEnabled) {
      return { previewEnabled: false, user: null };
    }

    const user = await getCurrentUser();
    return { previewEnabled: true, user };
  },
);
