import { z } from "zod";

import { TRACKING_STATUSES } from "./tracker.types.ts";

export const trackingStatusSchema = z.enum(TRACKING_STATUSES);

export const libraryEntryUpsertSchema = z
  .object({
    mangaId: z.string().uuid(),
    status: trackingStatusSchema,
    progressChapters: z.number().nonnegative().max(999_999).default(0),
    progressVolumes: z.number().nonnegative().max(999_999).default(0),
  })
  .strict();

export const mangaIdSchema = z.object({ mangaId: z.string().uuid() }).strict();

export const trackerRatingUpsertSchema = z
  .object({
    mangaId: z.string().uuid(),
    rating: z.number().int().min(1).max(5),
  })
  .strict();

export type LibraryEntryUpsertInput = z.infer<typeof libraryEntryUpsertSchema>;
export type MangaIdInput = z.infer<typeof mangaIdSchema>;
export type TrackerRatingUpsertInput = z.infer<
  typeof trackerRatingUpsertSchema
>;
