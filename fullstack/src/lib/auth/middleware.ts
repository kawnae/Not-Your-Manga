import { createMiddleware } from "@tanstack/react-start";

import {
  optionalUser,
  requireAdmin,
  requireUser,
  type AdminPrincipal,
  type VerifiedUser,
} from "@/lib/auth/authorize.server";

/**
 * Optional authentication for server functions.
 * Attaches minimal identity only — never tokens or secrets.
 */
export const optionalAuthMiddleware = createMiddleware({
  type: "function",
}).server(async ({ next }) => {
  const user = await optionalUser();
  const authUser = user
    ? ({ id: user.id } satisfies Pick<VerifiedUser, "id">)
    : null;
  return next({
    context: { authUser },
  });
});

/**
 * Required authentication for server functions.
 */
export const requireAuthMiddleware = createMiddleware({
  type: "function",
}).server(async ({ next }) => {
  const user = await requireUser();
  return next({
    context: {
      authUser: { id: user.id } satisfies Pick<VerifiedUser, "id">,
    },
  });
});

/**
 * Required administrator authorization for server functions.
 */
export const requireAdminMiddleware = createMiddleware({
  type: "function",
}).server(async ({ next }) => {
  const admin = await requireAdmin();
  const principal = {
    id: admin.user.id,
    role: "admin" as const,
  } satisfies Pick<AdminPrincipal["user"], "id"> & { role: "admin" };

  return next({
    context: {
      admin: principal,
    },
  });
});
