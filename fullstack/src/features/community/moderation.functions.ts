import { createServerFn } from "@tanstack/react-start";
import { ZodError } from "zod";

import { isAuthzError } from "@/lib/auth/errors";
import { requireAdminMiddleware } from "@/lib/auth/middleware";
import {
  assertAuthRateLimit,
  RATE_LIMIT_ERROR,
} from "@/lib/auth/rate-limit.server";

import type { CommentStatus, ReportStatus } from "./comment.schemas.ts";
import {
  isModerationError,
  moderationFail,
  moderationForbidden,
  moderationOk,
  moderationRateLimited,
  moderationUnauthorized,
  moderationUnexpected,
  moderationValidation,
  type ModerationResult,
} from "./moderation.errors.ts";
import {
  adminModerateCommentInputSchema,
  adminResolveReportInputSchema,
  adminSetUserModerationInputSchema,
  adminUserIdInputSchema,
  listAdminCommentsInputSchema,
  listAdminReportsInputSchema,
  listAdminUsersInputSchema,
  listModerationAuditInputSchema,
} from "./moderation.schemas.ts";
import type { UserModerationStatus } from "./moderation.schemas.ts";
import type {
  AdminCommentListResult,
  AdminReportListResult,
  AdminUserDetail,
  AdminUserListResult,
  ModerationAuditListResult,
} from "./moderation.types.ts";
import * as repository from "./moderation.repository.server.ts";

function mapHandlerError(error: unknown): ModerationResult<never> {
  if (isModerationError(error)) {
    return moderationFail(error);
  }
  if (isAuthzError(error)) {
    if (error.code === "UNAUTHENTICATED") {
      return moderationFail(moderationUnauthorized(error.message));
    }
    return moderationFail(moderationForbidden(error.message));
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return moderationFail(
      moderationValidation(
        issue?.message ?? "Invalid input.",
        issue?.path?.[0] != null ? String(issue.path[0]) : undefined,
      ),
    );
  }
  if (error instanceof Error && error.message === "RATE_LIMITED") {
    return moderationFail(moderationRateLimited(RATE_LIMIT_ERROR));
  }
  return moderationFail(moderationUnexpected());
}

async function runModeration<T>(
  operation: () => Promise<T>,
): Promise<ModerationResult<T>> {
  try {
    return moderationOk(await operation());
  } catch (error) {
    return mapHandlerError(error);
  }
}

function assertAdminModerationRate(adminId: string) {
  assertAuthRateLimit("admin-moderation", adminId);
}

export const listAdminReports = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(listAdminReportsInputSchema)
  .handler(async ({ data }): Promise<ModerationResult<AdminReportListResult>> =>
    runModeration(() => repository.listAdminReports(data)),
  );

export const listAdminModerationComments = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(listAdminCommentsInputSchema)
  .handler(
    async ({ data }): Promise<ModerationResult<AdminCommentListResult>> =>
      runModeration(() => repository.listAdminComments(data)),
  );

export const listAdminUsers = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(listAdminUsersInputSchema)
  .handler(async ({ data }): Promise<ModerationResult<AdminUserListResult>> =>
    runModeration(() => repository.listAdminUsers(data)),
  );

export const getAdminUser = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .validator(adminUserIdInputSchema)
  .handler(async ({ data }): Promise<ModerationResult<AdminUserDetail>> =>
    runModeration(() => repository.getAdminUserDetail(data.userId)),
  );

export const listModerationAudit = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(listModerationAuditInputSchema)
  .handler(
    async ({ data }): Promise<ModerationResult<ModerationAuditListResult>> =>
      runModeration(() => repository.listModerationAudit(data)),
  );

export const getOpenReportCount = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<ModerationResult<{ count: number }>> =>
    runModeration(async () => ({
      count: await repository.countOpenReports(),
    })),
  );

export const adminModerateComment = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(adminModerateCommentInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<
      ModerationResult<{
        id: string;
        status: CommentStatus;
        relatedReportsActioned: number;
      }>
    > =>
      runModeration(async () => {
        assertAdminModerationRate(context.admin.id);
        return repository.moderateComment(data);
      }),
  );

export const adminResolveCommentReport = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(adminResolveReportInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<
      ModerationResult<{
        id: string;
        status: ReportStatus;
        relatedReportsActioned: number;
      }>
    > =>
      runModeration(async () => {
        assertAdminModerationRate(context.admin.id);
        return repository.resolveCommentReport(data);
      }),
  );

export const adminSetUserModeration = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(adminSetUserModerationInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<
      ModerationResult<{ userId: string; status: UserModerationStatus }>
    > =>
      runModeration(async () => {
        assertAdminModerationRate(context.admin.id);
        return repository.setUserModeration(data);
      }),
  );
