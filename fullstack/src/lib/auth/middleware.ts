import { createMiddleware } from "@tanstack/react-start";

import {
  optionalUser,
  requireAdmin,
  requireUser,
  type AdminPrincipal,
  type VerifiedUser,
} from "@/lib/auth/authorize.server";
import { requireCommunityAccess } from "@/features/community/community-access.server";
import type { CommunityAccessSummary } from "@/features/community/comment.types";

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
 * Required authentication + community write access (not banned/suspended).
 * Prefer calling requireCommunityAccess inside handlers when you need
 * finer-grained error mapping; this middleware is for simple write gates.
 */
export const requireCommunityMiddleware = createMiddleware({
  type: "function",
}).server(async ({ next }) => {
  const user = await requireUser();
  const communityAccess: CommunityAccessSummary =
    await requireCommunityAccess();
  return next({
    context: {
      authUser: { id: user.id } satisfies Pick<VerifiedUser, "id">,
      communityAccess,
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
