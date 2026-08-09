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

export const mangaTypeSchema = z.enum(MANGA_TYPES);
export const seriesStatusSchema = z.enum(SERIES_STATUSES);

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
