import { createServerFn } from "@tanstack/react-start";
import { ZodError } from "zod";

import { isAuthzError } from "@/lib/auth/errors";
import { requireAdminMiddleware } from "@/lib/auth/middleware";

import {
  catalogueFail,
  catalogueOk,
  catalogueUnauthorized,
  catalogueForbidden,
  catalogueValidation,
  isCatalogueError,
  type CatalogueResult,
} from "./catalogue.errors";
import {
  changeMangaPublicationStatusInputSchema,
  createAdminMangaInputSchema,
  createGenreInputSchema,
  deleteAdminMangaInputSchema,
  deleteGenreInputSchema,
  listAdminMangaInputSchema,
  mangaIdSchema,
  renameGenreInputSchema,
  updateAdminMangaInputSchema,
} from "./catalogue.schemas";
import type {
  AdminGenre,
  AdminMangaDetail,
  AdminMangaListResult,
  AdminOverviewMetrics,
} from "./catalogue.types";
import * as repository from "./catalogue.repository.server";

function mapHandlerError(error: unknown): CatalogueResult<never> {
  if (isCatalogueError(error)) {
    return catalogueFail(error);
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

async function runCatalogue<T>(
  operation: () => Promise<T>,
): Promise<CatalogueResult<T>> {
  try {
    return catalogueOk(await operation());
  } catch (error) {
    return mapHandlerError(error);
  }
}

export const listAdminManga = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(listAdminMangaInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<AdminMangaListResult>> =>
    runCatalogue(() => repository.listAdminManga(data)),
  );

export const getAdminManga = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .validator(mangaIdSchema)
  .handler(async ({ data }): Promise<CatalogueResult<AdminMangaDetail>> =>
    runCatalogue(() => repository.getAdminManga(data.id)),
  );

export const createAdminManga = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(createAdminMangaInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runCatalogue(() => repository.createAdminManga(data)),
  );

export const updateAdminManga = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(updateAdminMangaInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runCatalogue(() => repository.updateAdminManga(data)),
  );

export const changeMangaPublicationStatus = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(changeMangaPublicationStatusInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runCatalogue(() => repository.changeMangaPublicationStatus(data)),
  );

export const deleteAdminManga = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(deleteAdminMangaInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runCatalogue(() => repository.deleteAdminManga(data)),
  );

export const listGenres = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<CatalogueResult<AdminGenre[]>> =>
    runCatalogue(() => repository.listGenres()),
  );

export const createGenre = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(createGenreInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<AdminGenre>> =>
    runCatalogue(() => repository.createGenre(data)),
  );

export const renameGenre = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(renameGenreInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<AdminGenre>> =>
    runCatalogue(() => repository.renameGenre(data)),
  );

export const deleteUnusedGenre = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(deleteGenreInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: number }>> =>
    runCatalogue(() => repository.deleteUnusedGenre(data)),
  );

export const getAdminOverview = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .handler(async (): Promise<CatalogueResult<AdminOverviewMetrics>> =>
    runCatalogue(() => repository.getAdminOverviewMetrics()),
  );
