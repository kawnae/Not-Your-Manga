import { z } from "zod";

import { paginationSchema } from "../catalogue/catalogue.schemas.ts";
import { chapterWriteInputSchema } from "../../chapters/schema.ts";
import { publicationStatusSchema } from "../../manga/schema.ts";

export const adminChapterSortSchema = z.enum([
  "updated_at",
  "chapter_number",
  "created_at",
]);

export const listAdminChaptersInputSchema = paginationSchema
  .extend({
    query: z.string().trim().max(200).optional().default(""),
    mangaId: z.string().uuid().optional().nullable(),
    publicationStatus: publicationStatusSchema.optional().nullable(),
    sort: adminChapterSortSchema.default("updated_at"),
  })
  .strict();

export type ListAdminChaptersInput = z.infer<
  typeof listAdminChaptersInputSchema
>;

export const createAdminChapterInputSchema = chapterWriteInputSchema
  .extend({
    publishedAt: z.string().datetime().optional().nullable(),
  })
  .strict();

export type CreateAdminChapterInput = z.infer<
  typeof createAdminChapterInputSchema
>;

export const updateAdminChapterInputSchema = createAdminChapterInputSchema
  .extend({
    id: z.string().uuid(),
  })
  .strict();

export type UpdateAdminChapterInput = z.infer<
  typeof updateAdminChapterInputSchema
>;

export const changeChapterPublicationStatusInputSchema = z
  .object({
    id: z.string().uuid(),
    publicationStatus: publicationStatusSchema,
    publishedAt: z.string().datetime().optional().nullable(),
  })
  .strict();

export type ChangeChapterPublicationStatusInput = z.infer<
  typeof changeChapterPublicationStatusInputSchema
>;

export const deleteAdminChapterInputSchema = z
  .object({
    id: z.string().uuid(),
  })
  .strict();

export type DeleteAdminChapterInput = z.infer<
  typeof deleteAdminChapterInputSchema
>;
