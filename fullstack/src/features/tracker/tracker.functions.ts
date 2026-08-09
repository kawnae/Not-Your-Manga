import { createServerFn } from "@tanstack/react-start";

import { requireAuthMiddleware } from "@/lib/auth/middleware";
import { requireCommunityAccess } from "@/features/community/community-access.server";

import {
  libraryEntryUpsertSchema,
  mangaIdSchema,
  trackerRatingUpsertSchema,
} from "./tracker.schemas.ts";
import * as repository from "./tracker.repository.server.ts";

export const listOwnLibrary = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(({ context }) => repository.listLibrary(context.authUser.id));

export const getOwnLibraryActivity = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .handler(({ context }) => repository.getLibraryActivity(context.authUser.id));

export const getOwnMangaCommunityState = createServerFn({ method: "GET" })
  .middleware([requireAuthMiddleware])
  .validator(mangaIdSchema)
  .handler(({ context, data }) =>
    repository.getCommunityState(context.authUser.id, data.mangaId),
  );

export const saveOwnLibraryEntry = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(libraryEntryUpsertSchema)
  .handler(async ({ context, data }) => {
    await requireCommunityAccess();
    await repository.upsertLibraryEntry(context.authUser.id, data);
    return { ok: true as const };
  });

export const removeOwnLibraryEntry = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(mangaIdSchema)
  .handler(async ({ context, data }) => {
    await requireCommunityAccess();
    await repository.removeLibraryEntry(context.authUser.id, data.mangaId);
    return { ok: true as const };
  });

export const saveOwnRating = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(trackerRatingUpsertSchema)
  .handler(async ({ context, data }) => {
    await requireCommunityAccess();
    await repository.upsertRating(context.authUser.id, data);
    return { ok: true as const };
  });

export const removeOwnRating = createServerFn({ method: "POST" })
  .middleware([requireAuthMiddleware])
  .validator(mangaIdSchema)
  .handler(async ({ context, data }) => {
    await requireCommunityAccess();
    await repository.removeRating(context.authUser.id, data.mangaId);
    return { ok: true as const };
  });
