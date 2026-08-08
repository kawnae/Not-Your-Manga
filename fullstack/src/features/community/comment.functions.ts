import { createServerFn } from "@tanstack/react-start";
import { ZodError } from "zod";

import { isAuthzError } from "@/lib/auth/errors";
import {
  optionalAuthMiddleware,
  requireAuthMiddleware,
} from "@/lib/auth/middleware";
import {
  assertAuthRateLimit,
  RATE_LIMIT_ERROR,
} from "@/lib/auth/rate-limit.server";
import { getRequestId } from "@/lib/security/request-context.server";
import { safeLog } from "@/lib/security/logger.server";

import {
  commentFail,
  commentForbidden,
  commentOk,
  commentRateLimited,
  commentUnauthorized,
  commentUnexpected,
  commentValidation,
  isCommentError,
  type CommentResult,
} from "./comment.errors.ts";
import {
  commentCreateInputSchema,
  commentDeleteInputSchema,
  commentEditInputSchema,
  commentReportCreateInputSchema,
  getOwnReportStatusInputSchema,
  listCommentsInputSchema,
} from "./comment.schemas.ts";
import type {
  CommentListResult,
  CommunityAccessSummary,
  OwnLibraryCommentListResult,
  OwnReportStatus,
  PublicComment,
} from "./comment.types.ts";
import * as repository from "./comment.repository.server.ts";
import {
  getOwnCommunityAccessSummary,
  requireCommunityAccess,
} from "./community-access.server.ts";

function mapHandlerError(error: unknown): CommentResult<never> {
  if (isCommentError(error)) {
    return commentFail(error);
  }
  if (isAuthzError(error)) {
    if (error.code === "UNAUTHENTICATED") {
      return commentFail(commentUnauthorized(error.message));
    }
    return commentFail(commentForbidden(error.message));
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return commentFail(
      commentValidation(
        issue?.message ?? "Invalid input.",
        issue?.path?.[0] != null ? String(issue.path[0]) : undefined,
      ),
    );
  }
  if (error instanceof Error && error.message === "RATE_LIMITED") {
    return commentFail(commentRateLimited(RATE_LIMIT_ERROR));
  }
  return commentFail(commentUnexpected());
}

async function runComment<T>(
  operation: () => Promise<T>,
): Promise<CommentResult<T>> {
  try {
    return commentOk(await operation());
  } catch (error) {
    return mapHandlerError(error);
  }
}

function assertScope(scope: string, subject: string) {
  assertAuthRateLimit(scope, subject);
}

export const listComments = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(listCommentsInputSchema)
  .handler(
    async ({ data, context }): Promise<CommentResult<CommentListResult>> =>
      runComment(() =>
        repository.listComments(data, context.authUser?.id ?? null),
      ),
  );

export const listOwnComments = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async ({ context }): Promise<CommentResult<OwnLibraryCommentListResult>> =>
      runComment(() => repository.listOwnComments(context.authUser.id)),
  );

export const createComment = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(commentCreateInputSchema)
  .handler(async ({ data, context }): Promise<CommentResult<PublicComment>> =>
    runComment(async () => {
      assertScope("comment-create", context.authUser.id);
      await requireCommunityAccess();
      const created = await repository.createComment(context.authUser.id, data);
      safeLog("info", {
        event: "comment_created",
        requestId: getRequestId(),
        stage: data.mangaId ? "manga" : "chapter",
      });
      return created;
    }),
  );

export const updateOwnComment = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(commentEditInputSchema)
  .handler(async ({ data, context }): Promise<CommentResult<PublicComment>> =>
    runComment(async () => {
      assertScope("comment-edit", context.authUser.id);
      await requireCommunityAccess();
      const updated = await repository.updateOwnComment(
        context.authUser.id,
        data,
      );
      safeLog("info", {
        event: "comment_edited",
        requestId: getRequestId(),
      });
      return updated;
    }),
  );

export const deleteOwnComment = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(commentDeleteInputSchema)
  .handler(async ({ data, context }): Promise<CommentResult<{ id: string }>> =>
    runComment(async () => {
      assertScope("comment-delete", context.authUser.id);
      await requireCommunityAccess();
      const deleted = await repository.deleteOwnComment(
        context.authUser.id,
        data.commentId,
      );
      safeLog("info", {
        event: "comment_deleted_by_user",
        requestId: getRequestId(),
      });
      return deleted;
    }),
  );

export const reportComment = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(commentReportCreateInputSchema)
  .handler(async ({ data, context }): Promise<CommentResult<{ id: string }>> =>
    runComment(async () => {
      assertScope("comment-report", context.authUser.id);
      await requireCommunityAccess();
      const report = await repository.reportComment(context.authUser.id, data);
      safeLog("info", {
        event: "comment_reported",
        requestId: getRequestId(),
        stage: data.reason,
      });
      return report;
    }),
  );

export const getOwnReportStatus = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .validator(getOwnReportStatusInputSchema)
  .handler(async ({ data, context }): Promise<CommentResult<OwnReportStatus>> =>
    runComment(() =>
      repository.getOwnReportStatus(context.authUser.id, data.commentId),
    ),
  );

export const getOwnCommunityAccess = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(async (): Promise<CommentResult<CommunityAccessSummary>> =>
    runComment(() => getOwnCommunityAccessSummary()),
  );
