import { z } from "zod";

import {
  mangaWriteInputSchema,
  publicationStatusSchema,
  mangaTypeSchema,
  seriesStatusSchema,
  mangaTitleSchema,
} from "../../manga/schema.ts";

export const paginationSchema = z
  .object({
    page: z.number().int().min(1).max(10_000).default(1),
    pageSize: z.number().int().min(1).max(50).default(10),
  })
  .strict();

export const adminMangaSortSchema = z.enum([
  "updated_at",
  "created_at",
  "title",
]);

export const listAdminMangaInputSchema = z
  .object({
    query: z.string().trim().max(200).optional().default(""),
    publicationStatus: publicationStatusSchema.optional().nullable(),
    mangaType: mangaTypeSchema.optional().nullable(),
    seriesStatus: seriesStatusSchema.optional().nullable(),
    genreId: z.number().int().positive().optional().nullable(),
    sort: adminMangaSortSchema.default("updated_at"),
    page: z.number().int().min(1).max(10_000).default(1),
    pageSize: z.number().int().min(1).max(50).default(10),
  })
  .strict();

export type ListAdminMangaInput = z.infer<typeof listAdminMangaInputSchema>;

export const mangaIdSchema = z.object({ id: z.string().uuid() }).strict();

export const createAdminMangaInputSchema = mangaWriteInputSchema.extend({
  publishedAt: z.string().datetime().optional().nullable(),
});

export type CreateAdminMangaInput = z.infer<typeof createAdminMangaInputSchema>;

export const updateAdminMangaInputSchema = createAdminMangaInputSchema
  .extend({
    id: z.string().uuid(),
  })
  .strict();

export type UpdateAdminMangaInput = z.infer<typeof updateAdminMangaInputSchema>;

export const changeMangaPublicationStatusInputSchema = z
  .object({
    id: z.string().uuid(),
    publicationStatus: publicationStatusSchema,
    publishedAt: z.string().datetime().optional().nullable(),
  })
  .strict();

export type ChangeMangaPublicationStatusInput = z.infer<
  typeof changeMangaPublicationStatusInputSchema
>;

export const deleteAdminMangaInputSchema = z
  .object({
    id: z.string().uuid(),
    confirmationTitle: mangaTitleSchema,
  })
  .strict();

export type DeleteAdminMangaInput = z.infer<typeof deleteAdminMangaInputSchema>;

const genreSlugSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Invalid slug format.");

export const createGenreInputSchema = z
  .object({
    name: z.string().trim().min(1).max(64),
    slug: genreSlugSchema,
  })
  .strict();

export type CreateGenreInput = z.infer<typeof createGenreInputSchema>;

export const renameGenreInputSchema = z
  .object({
    id: z.number().int().positive(),
    name: z.string().trim().min(1).max(64),
  })
  .strict();

export type RenameGenreInput = z.infer<typeof renameGenreInputSchema>;

export const deleteGenreInputSchema = z
  .object({
    id: z.number().int().positive(),
  })
  .strict();

export type DeleteGenreInput = z.infer<typeof deleteGenreInputSchema>;
