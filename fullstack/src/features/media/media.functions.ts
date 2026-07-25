import { createServerFn } from "@tanstack/react-start";
import { ZodError } from "zod";

import { isAuthzError } from "@/lib/auth/errors";
import { requireAdminMiddleware } from "@/lib/auth/middleware";

import {
  isMediaError,
  mediaFail,
  mediaForbidden,
  mediaOk,
  mediaUnauthorized,
  mediaValidation,
  type MediaResult,
} from "./media.errors.ts";
import {
  activateCoverSchema,
  cancelMediaUploadSchema,
  cleanupAbandonedUploadsSchema,
  createChapterPageUploadIntentSchema,
  createCoverUploadIntentSchema,
  deleteChapterPageSchema,
  deleteCoverSchema,
  finalizeChapterPageUploadBatchSchema,
  finalizeCoverUploadSchema,
  listChapterPagesAdminSchema,
  listMangaCoversAdminSchema,
  reorderChapterPagesSchema,
  retryFailedMediaUploadSchema,
} from "./media.schemas.ts";
import type {
  ChapterPageUploadIntentBatch,
  CleanupAbandonedResult,
  CoverUploadIntent,
  FinalizeCoverResult,
  FinalizePageBatchResult,
  MediaCoverView,
  MediaOverviewMetrics,
  MediaPageView,
} from "./media.types.ts";
import * as repository from "./media.repository.server.ts";

function mapHandlerError(error: unknown): MediaResult<never> {
  if (isMediaError(error)) return mediaFail(error);
  if (error instanceof Error && error.message === "RATE_LIMITED") {
    return mediaFail(
      mediaValidation("Too many attempts. Please wait a moment and try again."),
    );
  }
  if (isAuthzError(error)) {
    if (error.code === "UNAUTHENTICATED") {
      return mediaFail(mediaUnauthorized(error.message));
    }
    return mediaFail(mediaForbidden(error.message));
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return mediaFail(
      mediaValidation(
        issue?.message ?? "Invalid input.",
        issue?.path?.[0] != null ? String(issue.path[0]) : undefined,
      ),
    );
  }
  return mediaFail(mediaValidation("Something went wrong. Please try again."));
}

async function runMedia<T>(
  operation: () => Promise<T>,
): Promise<MediaResult<T>> {
  try {
    return mediaOk(await operation());
  } catch (error) {
    return mapHandlerError(error);
  }
}

export const createCoverUploadIntent = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(createCoverUploadIntentSchema)
  .handler(async ({ data }): Promise<MediaResult<CoverUploadIntent>> =>
    runMedia(async () => {
      const result = await repository.createCoverUploadIntent({
        mangaId: data.mangaId,
        fileName: data.fileName,
        contentType: data.contentType,
        byteSize: data.byteSize,
        activateOnReady: data.activateOnReady,
      });
      return {
        coverId: result.coverId,
        mangaId: result.mangaId,
        upload: result.upload,
      };
    }),
  );

export const finalizeCoverUpload = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(finalizeCoverUploadSchema)
  .handler(async ({ data }): Promise<MediaResult<FinalizeCoverResult>> =>
    runMedia(() => repository.finalizeCoverUpload({ coverId: data.coverId })),
  );

export const createChapterPageUploadIntent = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(createChapterPageUploadIntentSchema)
  .handler(
    async ({ data }): Promise<MediaResult<ChapterPageUploadIntentBatch>> =>
      runMedia(() =>
        repository.createChapterPageUploadIntentBatch({
          chapterId: data.chapterId,
          files: data.files,
        }),
      ),
  );

export const finalizeChapterPageUploadBatch = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(finalizeChapterPageUploadBatchSchema)
  .handler(async ({ data }): Promise<MediaResult<FinalizePageBatchResult>> =>
    runMedia(() =>
      repository.finalizeChapterPageUploadBatch({
        chapterId: data.chapterId,
        pageIds: data.pageIds,
      }),
    ),
  );

export const cancelMediaUpload = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(cancelMediaUploadSchema)
  .handler(async ({ data }): Promise<MediaResult<{ cancelled: true }>> =>
    runMedia(() => repository.cancelMediaUpload(data)),
  );

export const retryFailedMediaUpload = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(retryFailedMediaUploadSchema)
  .handler(
    async ({
      data,
    }): Promise<
      MediaResult<CoverUploadIntent | ChapterPageUploadIntentBatch>
    > => runMedia(() => repository.retryFailedMediaUpload(data)),
  );

export const activateCover = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(activateCoverSchema)
  .handler(async ({ data }): Promise<MediaResult<MediaCoverView>> =>
    runMedia(() => repository.activateCover(data.coverId)),
  );

export const deleteCover = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(deleteCoverSchema)
  .handler(async ({ data }): Promise<MediaResult<{ deleted: true }>> =>
    runMedia(() => repository.deleteCover(data.coverId)),
  );

export const deleteChapterPage = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(deleteChapterPageSchema)
  .handler(async ({ data }): Promise<MediaResult<{ deleted: true }>> =>
    runMedia(() => repository.deleteChapterPage(data.pageId)),
  );

export const reorderChapterPages = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(reorderChapterPagesSchema)
  .handler(async ({ data }): Promise<MediaResult<MediaPageView[]>> =>
    runMedia(() =>
      repository.reorderChapterPages({
        chapterId: data.chapterId,
        orderedPageIds: data.orderedPageIds,
      }),
    ),
  );

export const listMangaCoversAdmin = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .validator(listMangaCoversAdminSchema)
  .handler(async ({ data }): Promise<MediaResult<MediaCoverView[]>> =>
    runMedia(() => repository.listMangaCoversAdmin(data.mangaId)),
  );

export const listChapterPagesAdmin = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .validator(listChapterPagesAdminSchema)
  .handler(async ({ data }): Promise<MediaResult<MediaPageView[]>> =>
    runMedia(() => repository.listChapterPagesAdmin(data.chapterId)),
  );

export const getMediaOverviewMetrics = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<MediaResult<MediaOverviewMetrics>> =>
    runMedia(() => repository.getMediaOverviewMetrics()),
  );

export const cleanupAbandonedUploads = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(cleanupAbandonedUploadsSchema)
  .handler(async ({ data }): Promise<MediaResult<CleanupAbandonedResult>> =>
    runMedia(() => repository.cleanupAbandonedUploads(data)),
  );
