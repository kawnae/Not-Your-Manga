import { z } from "zod";

/** Matches public.manga.manga_type */
export const MANGA_TYPES = ["manga", "manhwa", "manhua"] as const;
export type MangaType = (typeof MANGA_TYPES)[number];

/** Matches public.manga.series_status */
export const SERIES_STATUSES = [
  "ongoing",
  "completed",
  "hiatus",
  "cancelled",
] as const;
export type SeriesStatus = (typeof SERIES_STATUSES)[number];

/** Matches publication_status on manga and chapters */
export const PUBLICATION_STATUSES = ["draft", "published", "archived"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export const mangaTypeSchema = z.enum(MANGA_TYPES);
export const seriesStatusSchema = z.enum(SERIES_STATUSES);
export const publicationStatusSchema = z.enum(PUBLICATION_STATUSES);

/**
 * Lowercase slug: a–z, 0–9, single hyphens between groups.
 * Must not start/end with a hyphen.
 */
export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Invalid slug format.");

export const mangaTitleSchema = z.string().trim().min(1).max(200);
export const mangaSynopsisSchema = z.string().trim().min(1).max(10000);
export const personNameSchema = z.string().trim().min(1).max(200);
export const optionalPersonNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .optional()
  .nullable();
export const releaseYearSchema = z
  .number()
  .int()
  .min(1900)
  .max(2100)
  .optional()
  .nullable();

/** Browser/admin form input — no ownership or privileged IDs. */
export const mangaWriteInputSchema = z
  .object({
    slug: slugSchema,
    title: mangaTitleSchema,
    alternativeTitles: z
      .array(z.string().trim().min(1).max(200))
      .max(20)
      .default([]),
    synopsis: mangaSynopsisSchema,
    author: personNameSchema,
    artist: optionalPersonNameSchema,
    serialization: optionalPersonNameSchema,
    mangaType: mangaTypeSchema,
    seriesStatus: seriesStatusSchema,
    publicationStatus: publicationStatusSchema.default("draft"),
    releaseYear: releaseYearSchema,
    genreIds: z.array(z.number().int().positive()).max(30).default([]),
  })
  .strict();

export type MangaWriteInput = z.infer<typeof mangaWriteInputSchema>;
