import { createServerFn } from "@tanstack/react-start";
import { ZodError } from "zod";

import {
  catalogueFail,
  catalogueForbidden,
  catalogueOk,
  catalogueUnauthorized,
  catalogueValidation,
  isCatalogueError,
  type CatalogueResult,
} from "@/features/admin/catalogue/catalogue.errors";
import { isAuthzError } from "@/lib/auth/errors";
import { requireAdminMiddleware } from "@/lib/auth/middleware";

import {
  changeChapterPublicationStatusInputSchema,
  createAdminChapterInputSchema,
  deleteAdminChapterInputSchema,
  listAdminChaptersInputSchema,
  updateAdminChapterInputSchema,
} from "./chapter.schemas";
import type {
  AdminChapterDetail,
  AdminChapterListResult,
} from "./chapter.types";
import * as repository from "./chapter.repository.server";
import { z } from "zod";

const chapterIdSchema = z.object({ id: z.string().uuid() }).strict();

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

async function runChapter<T>(
  operation: () => Promise<T>,
): Promise<CatalogueResult<T>> {
  try {
    return catalogueOk(await operation());
  } catch (error) {
    return mapHandlerError(error);
  }
}

export const listAdminChapters = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(listAdminChaptersInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<AdminChapterListResult>> =>
    runChapter(() => repository.listAdminChapters(data)),
  );

export const getAdminChapter = createServerFn({ method: "GET" })
  .middleware([requireAdminMiddleware])
  .validator(chapterIdSchema)
  .handler(async ({ data }): Promise<CatalogueResult<AdminChapterDetail>> =>
    runChapter(() => repository.getAdminChapter(data.id)),
  );

export const createAdminChapter = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(createAdminChapterInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runChapter(() => repository.createAdminChapter(data)),
  );

export const updateAdminChapter = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(updateAdminChapterInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runChapter(() => repository.updateAdminChapter(data)),
  );

export const changeChapterPublicationStatus = createServerFn({
  method: "POST",
})
  .middleware([requireAdminMiddleware])
  .validator(changeChapterPublicationStatusInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runChapter(() => repository.changeChapterPublicationStatus(data)),
  );

export const deleteAdminChapter = createServerFn({ method: "POST" })
  .middleware([requireAdminMiddleware])
  .validator(deleteAdminChapterInputSchema)
  .handler(async ({ data }): Promise<CatalogueResult<{ id: string }>> =>
    runChapter(() => repository.deleteAdminChapter(data)),
  );
