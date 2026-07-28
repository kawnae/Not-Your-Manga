import { z } from "zod";

export const ratingValueSchema = z.number().int().min(1).max(5);

/** Ordinary user rating input — no user_id. */
export const ratingUpsertInputSchema = z
  .object({
    mangaId: z.string().uuid(),
    rating: ratingValueSchema,
  })
  .strict();

export const bookmarkToggleInputSchema = z
  .object({
    mangaId: z.string().uuid(),
  })
  .strict();

export const pageOffsetRatioSchema = z.number().min(0).max(1);

export const readingProgressUpsertInputSchema = z
  .object({
    chapterId: z.string().uuid(),
    lastPageNumber: z.number().int().positive(),
    pageOffsetRatio: pageOffsetRatioSchema.default(0),
    completed: z.boolean().default(false),
  })
  .strict();

export const chapterProgressLookupInputSchema = z
  .object({
    chapterId: z.string().uuid(),
  })
  .strict();

export const mangaProgressLookupInputSchema = z
  .object({
    mangaId: z.string().uuid(),
  })
  .strict();

export type RatingUpsertInput = z.infer<typeof ratingUpsertInputSchema>;
export type BookmarkToggleInput = z.infer<typeof bookmarkToggleInputSchema>;
export type ReadingProgressUpsertInput = z.infer<
  typeof readingProgressUpsertInputSchema
>;
export type ChapterProgressLookupInput = z.infer<
  typeof chapterProgressLookupInputSchema
>;
export type MangaProgressLookupInput = z.infer<
  typeof mangaProgressLookupInputSchema
>;
