import { createServerFn } from "@tanstack/react-start";
import { ZodError } from "zod";

import { isAuthzError } from "@/lib/auth/errors";
import {
  optionalAuthMiddleware,
  requireAuthMiddleware,
} from "@/lib/auth/middleware";
import {
  bookmarkToggleInputSchema,
  chapterProgressLookupInputSchema,
  mangaProgressLookupInputSchema,
  readingProgressUpsertInputSchema,
} from "@/features/library/schema";
import { requireCommunityAccess } from "@/features/community/community-access.server";
import { isCommentError } from "@/features/community/comment.errors";

import {
  catalogueFail,
  catalogueForbidden,
  catalogueOk,
  catalogueUnauthorized,
  catalogueValidation,
  isCatalogueError,
  type CatalogueResult,
} from "./public-catalogue.errors";
import {
  getPublishedChapterInputSchema,
  listPublicMangaInputSchema,
  liveSearchPublishedMangaInputSchema,
  mangaSlugInputSchema,
  relatedMangaInputSchema,
} from "./public-catalogue.schemas";
import type {
  PublicChapterReader,
  PublicChapterSummary,
  PublicGenre,
  PublicLibraryActivity,
  PublicLibraryItem,
  PublicMangaCard,
  PublicMangaDetail,
  PublicMangaListResult,
  PublicMangaLiveSearchResult,
  PublicReadingProgress,
} from "./public-catalogue.types";
import * as repository from "./public-catalogue.repository.server";

function mapHandlerError(error: unknown): CatalogueResult<never> {
  if (isCatalogueError(error)) {
    return catalogueFail(error);
  }
  if (isCommentError(error)) {
    return catalogueFail(catalogueForbidden(error.message));
  }
  if (isAuthzError(error)) {
    if (error.code === "UNAUTHENTICATED") {
      return catalogueFail(catalogueUnauthorized(error.message));
    }
    return catalogueFail(catalogueForbidden(error.message));
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0];
    return catalogueFail(
      catalogueValidation(
        issue?.message ?? "Invalid input.",
        issue?.path?.[0] != null ? String(issue.path[0]) : undefined,
      ),
    );
  }
  return catalogueFail(
    catalogueValidation("Something went wrong. Please try again."),
  );
}

async function runPublicCatalogue<T>(
  operation: () => Promise<T>,
): Promise<CatalogueResult<T>> {
  try {
    return catalogueOk(await operation());
  } catch (error) {
    return mapHandlerError(error);
  }
}

/** Public — anonymous browsing is fully supported. */
export const listPublishedManga = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(listPublicMangaInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<PublicMangaListResult>> =>
    runPublicCatalogue(() => repository.listPublishedManga(data)),
  );

/** Public live search for navigation / mobile search overlay. */
export const searchPublishedMangaLive = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(liveSearchPublishedMangaInputSchema)
  .handler(
    async ({ data }): Promise<CatalogueResult<PublicMangaLiveSearchResult>> =>
      runPublicCatalogue(() => repository.searchPublishedMangaLive(data)),
  );

export const getPublishedManga = createServerFn({ method: "GET" })
  .middleware([optionalAuthMiddleware])
  .validator(mangaSlugInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<PublicMangaDetail>> =>
    runPublicCatalogue(() => repository.getPublishedMangaBySlug(data.slug)),
  );

export const listPublishedChapters = createServerFn({ method: "GET" })
  .middleware([optionalAuthMiddleware])
  .validator(mangaSlugInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<PublicChapterSummary[]>> =>
    runPublicCatalogue(() => repository.listPublishedChapters(data.slug)),
  );

export const getPublishedChapter = createServerFn({ method: "GET" })
  .middleware([optionalAuthMiddleware])
  .validator(getPublishedChapterInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<PublicChapterReader>> =>
    runPublicCatalogue(() =>
      repository.getPublishedChapterByMangaSlugAndId(data.slug, data.chapterId),
    ),
  );

export const listPublicGenres = createServerFn({ method: "GET" }).handler(
  async (): Promise<CatalogueResult<PublicGenre[]>> =>
    runPublicCatalogue(() => repository.listGenres()),
);

export const getRelatedManga = createServerFn({ method: "GET" })
  .validator(relatedMangaInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<PublicMangaCard[]>> =>
    runPublicCatalogue(() => repository.getRelatedManga(data.slug, data.limit)),
  );

/** Library — requires a signed-in user; user id comes from the verified session. */
export const listLibrary = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(async ({ context }): Promise<CatalogueResult<PublicLibraryItem[]>> =>
    runPublicCatalogue(() =>
      repository.listLibraryForUser(context.authUser.id),
    ),
  );

export const getLibraryActivity = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(
    async ({ context }): Promise<CatalogueResult<PublicLibraryActivity>> =>
      runPublicCatalogue(() =>
        repository.getLibraryActivityForUser(context.authUser.id),
      ),
  );

export const getMangaBookmarkStatus = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .validator(bookmarkToggleInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<CatalogueResult<{ bookmarked: boolean }>> =>
      runPublicCatalogue(async () => ({
        bookmarked: await repository.isMangaBookmarked(
          context.authUser.id,
          data.mangaId,
        ),
      })),
  );

export const toggleLibraryBookmark = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(bookmarkToggleInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<CatalogueResult<{ bookmarked: boolean }>> =>
      runPublicCatalogue(async () => {
        await requireCommunityAccess();
        return repository.toggleBookmark(context.authUser.id, data.mangaId);
      }),
  );

export const upsertReadingProgress = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(readingProgressUpsertInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<
      CatalogueResult<{
        chapterId: string;
        lastPageNumber: number;
        pageOffsetRatio: number;
        completed: boolean;
      }>
    > =>
      runPublicCatalogue(async () => {
        await requireCommunityAccess();
        return repository.upsertReadingProgress(context.authUser.id, data);
      }),
  );

export const getChapterReadingProgress = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .validator(chapterProgressLookupInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<CatalogueResult<PublicReadingProgress | null>> =>
      runPublicCatalogue(() =>
        repository.getReadingProgressForChapter(
          context.authUser.id,
          data.chapterId,
        ),
      ),
  );

export const getLatestMangaReadingProgress = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .validator(mangaProgressLookupInputSchema)
  .handler(
    async ({
      data,
      context,
    }): Promise<CatalogueResult<PublicReadingProgress | null>> =>
      runPublicCatalogue(() =>
        repository.getLatestReadingProgressForManga(
          context.authUser.id,
          data.mangaId,
        ),
      ),
  );

export const resolveThisWeekMangaSlug = createServerFn({
  method: "GET",
}).handler(async (): Promise<CatalogueResult<{ slug: string | null }>> =>
  runPublicCatalogue(async () => ({
    slug: await repository.getLatestPublishedMangaSlug(),
  })),
);

export const resolveRandomMangaSlug = createServerFn({ method: "GET" }).handler(
  async (): Promise<CatalogueResult<{ slug: string | null }>> =>
    runPublicCatalogue(async () => ({
      slug: await repository.getRandomPublishedMangaSlug(),
    })),
);
