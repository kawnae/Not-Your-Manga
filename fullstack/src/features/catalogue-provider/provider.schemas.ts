import { z } from "zod";

import { mangaTypeSchema, seriesStatusSchema } from "../manga/schema.ts";

export const normalizedMangaSchema = z
  .object({
    source: z.string().trim().min(1).max(64),
    externalId: z.string().trim().min(1).max(200),
    sourceUrl: z
      .string()
      .url()
      .refine((url) => url.startsWith("https://")),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(100),
    title: z.string().trim().min(1).max(200),
    alternativeTitles: z.array(z.string().trim().min(1).max(200)).max(50),
    synopsis: z.string().trim().max(10_000),
    authors: z.array(z.string().trim().min(1).max(200)).max(30),
    artists: z.array(z.string().trim().min(1).max(200)).max(30),
    mangaType: mangaTypeSchema,
    seriesStatus: seriesStatusSchema,
    releaseYear: z.number().int().min(1000).max(3000).nullable(),
    coverUrl: z
      .string()
      .url()
      .refine((url) => url.startsWith("https://"))
      .nullable(),
    genres: z.array(z.string().trim().min(1).max(64)).max(50),
    totalChapters: z.number().nonnegative().nullable(),
    totalVolumes: z.number().nonnegative().nullable(),
    metadataUpdatedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .strict();

export const catalogueQuerySchema = z
  .object({
    query: z.string().trim().max(200).optional(),
    genres: z.array(z.string().trim().min(1).max(64)).max(20).optional(),
    mangaTypes: z.array(mangaTypeSchema).max(3).optional(),
    seriesStatus: seriesStatusSchema.optional().nullable(),
    releaseYear: z.number().int().min(1000).max(3000).optional().nullable(),
    sort: z
      .enum(["relevance", "popular", "trending", "recent", "title_asc"])
      .optional(),
    page: z.number().int().min(1).max(10_000).default(1),
    pageSize: z.number().int().min(1).max(48).default(24),
  })
  .strict();

export const providerIdentitySchema = z
  .object({
    source: z.string().trim().min(1).max(64),
    externalId: z.string().trim().min(1).max(200),
  })
  .strict();

export type CatalogueQueryInput = z.input<typeof catalogueQuerySchema>;
