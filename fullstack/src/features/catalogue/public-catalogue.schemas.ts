import { z } from "zod";

import { slugSchema } from "../manga/schema.ts";

export const publicMangaSortSchema = z.enum([
  "updated_at",
  "published_at",
  "title",
  "rating",
]);

export const listPublicMangaInputSchema = z
  .object({
    search: z.string().trim().max(200).optional().default(""),
    genreSlug: z.string().trim().min(1).max(64).optional().nullable(),
    sort: publicMangaSortSchema.default("updated_at"),
    page: z.number().int().min(1).max(10_000).default(1),
    pageSize: z.number().int().min(1).max(48).default(24),
  })
  .strict();

export type ListPublicMangaInput = z.infer<typeof listPublicMangaInputSchema>;

export const mangaSlugInputSchema = z.object({ slug: slugSchema }).strict();

export type MangaSlugInput = z.infer<typeof mangaSlugInputSchema>;

export const getPublishedChapterInputSchema = z
  .object({
    slug: slugSchema,
    chapterId: z.string().uuid(),
  })
  .strict();

export type GetPublishedChapterInput = z.infer<
  typeof getPublishedChapterInputSchema
>;

export const relatedMangaInputSchema = z
  .object({
    slug: slugSchema,
    limit: z.number().int().min(1).max(12).optional().default(4),
  })
  .strict();

export type RelatedMangaInput = z.infer<typeof relatedMangaInputSchema>;

/** Aliases used by server functions. */
export const listPublishedMangaInputSchema = listPublicMangaInputSchema;
export const mangaSlugSchema = mangaSlugInputSchema;
export const chapterReaderInputSchema = getPublishedChapterInputSchema;
export const updateReadingProgressInputSchema = z
  .object({
    chapterId: z.string().uuid(),
    pageNumber: z.number().int().positive(),
    pageOffsetRatio: z.number().min(0).max(1).optional().default(0),
    completed: z.boolean().optional().default(false),
  })
  .strict();

export type UpdateReadingProgressInput = z.infer<
  typeof updateReadingProgressInputSchema
>;
