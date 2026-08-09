import { createServerFn } from "@tanstack/react-start";

import { optionalAuthMiddleware } from "@/lib/auth/middleware";
import { catalogueQuerySchema } from "@/features/catalogue-provider/provider.schemas";

import {
  catalogueLiveSearchInputSchema,
  catalogueRelatedInputSchema,
  catalogueSlugInputSchema,
} from "./catalogue.schemas";
import * as repository from "./catalogue.repository.server";

export const browseManga = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(catalogueQuerySchema)
  .handler(({ data }) => repository.browse(data));

export const searchManga = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(catalogueQuerySchema)
  .handler(({ data }) => repository.search(data));

export const searchMangaLive = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(catalogueLiveSearchInputSchema)
  .handler(async ({ data }) => ({
    items: (
      await repository.search({
        query: data.query,
        page: 1,
        pageSize: data.limit,
      })
    ).items,
  }));

export const getMangaDetail = createServerFn({ method: "GET" })
  .middleware([optionalAuthMiddleware])
  .validator(catalogueSlugInputSchema)
  .handler(({ data }) => repository.detail(data.slug));

export const getRelatedTitles = createServerFn({ method: "GET" })
  .middleware([optionalAuthMiddleware])
  .validator(catalogueRelatedInputSchema)
  .handler(({ data }) => repository.related(data.slug, data.limit));

export const getTrendingManga = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(catalogueQuerySchema)
  .handler(({ data }) => repository.discover("trending", data));

export const getCurrentManga = createServerFn({ method: "POST" })
  .middleware([optionalAuthMiddleware])
  .validator(catalogueQuerySchema)
  .handler(({ data }) => repository.discover("current", data));

export const getRandomMangaSlug = createServerFn({ method: "GET" })
  .middleware([optionalAuthMiddleware])
  .handler(() => repository.randomSlug());
