import { z } from "zod";

import { publicationStatusSchema } from "../manga/schema.ts";

export const chapterNumberSchema = z
  .number()
  .min(0)
  .refine((value) => Number.isFinite(value), "Chapter number must be finite.");

export const volumeNumberSchema = z
  .number()
  .min(0)
  .finite()
  .optional()
  .nullable();

export const chapterTitleSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .optional()
  .nullable();

/** Browser/admin form input — no ownership IDs. */
export const chapterWriteInputSchema = z
  .object({
    mangaId: z.string().uuid(),
    chapterNumber: chapterNumberSchema,
    title: chapterTitleSchema,
    volumeNumber: volumeNumberSchema,
    publicationStatus: publicationStatusSchema.default("draft"),
  })
  .strict();

export type ChapterWriteInput = z.infer<typeof chapterWriteInputSchema>;
