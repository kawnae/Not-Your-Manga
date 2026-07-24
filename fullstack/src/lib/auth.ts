import { useRouteContext } from "@tanstack/react-router";

import type { AuthUser } from "./auth/types";

export type { AuthUser } from "./auth/types";

/**
 * Current user from the root route context (loaded via Supabase getUser on the server).
 * localStorage is never consulted for identity.
 */
export function useAuth(): { user: AuthUser | null } {
  const user = useRouteContext({
    from: "__root__",
    select: (ctx) => ctx.user,
  });

  return { user };
}
