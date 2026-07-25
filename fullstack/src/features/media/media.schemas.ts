import { z } from "zod";

import {
  MAX_COVER_BYTES,
  MAX_PAGE_BYTES,
  MAX_PAGES_PER_BATCH,
  MEDIA_ALLOWED_MIME_TYPES,
} from "./media.constants.ts";

export const mediaAllowedMimeSchema = z.enum(MEDIA_ALLOWED_MIME_TYPES);

export const originalFileNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((value) => !value.includes(".."), "Invalid file name.")
  .refine(
    (value) => !value.includes("/") && !value.includes("\\"),
    "Invalid file name.",
  );

export const createCoverUploadIntentSchema = z
  .object({
    mangaId: z.string().uuid(),
    fileName: originalFileNameSchema,
    contentType: mediaAllowedMimeSchema,
    byteSize: z.number().int().positive().max(MAX_COVER_BYTES),
    activateOnReady: z.boolean().optional().default(true),
  })
  .strict();

export const createChapterPageUploadIntentSchema = z
  .object({
    chapterId: z.string().uuid(),
    files: z
      .array(
        z
          .object({
            clientId: z.string().trim().min(1).max(64),
            fileName: originalFileNameSchema,
            contentType: mediaAllowedMimeSchema,
            byteSize: z.number().int().positive().max(MAX_PAGE_BYTES),
            pageNumber: z.number().int().positive(),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_PAGES_PER_BATCH),
  })
  .strict()
  .superRefine((value, ctx) => {
    const pages = value.files.map((f) => f.pageNumber);
    if (new Set(pages).size !== pages.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Duplicate page numbers in batch.",
        path: ["files"],
      });
    }
  });

export const finalizeCoverUploadSchema = z
  .object({
    coverId: z.string().uuid(),
  })
  .strict();

export const finalizeChapterPageUploadBatchSchema = z
  .object({
    chapterId: z.string().uuid(),
    pageIds: z.array(z.string().uuid()).min(1).max(MAX_PAGES_PER_BATCH),
  })
  .strict();

export const cancelMediaUploadSchema = z
  .object({
    kind: z.enum(["cover", "page"]),
    id: z.string().uuid(),
  })
  .strict();

export const retryFailedMediaUploadSchema = z
  .object({
    kind: z.enum(["cover", "page"]),
    id: z.string().uuid(),
    fileName: originalFileNameSchema,
    contentType: mediaAllowedMimeSchema,
    byteSize: z.number().int().positive(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const max = value.kind === "cover" ? MAX_COVER_BYTES : MAX_PAGE_BYTES;
    if (value.byteSize > max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "File is too large.",
        path: ["byteSize"],
      });
    }
  });

export const reorderChapterPagesSchema = z
  .object({
    chapterId: z.string().uuid(),
    orderedPageIds: z.array(z.string().uuid()).min(1),
  })
  .strict();

export const deleteCoverSchema = z
  .object({
    coverId: z.string().uuid(),
  })
  .strict();

export const deleteChapterPageSchema = z
  .object({
    pageId: z.string().uuid(),
  })
  .strict();

export const activateCoverSchema = z
  .object({
    coverId: z.string().uuid(),
  })
  .strict();

export const cleanupAbandonedUploadsSchema = z
  .object({
    olderThanMinutes: z
      .number()
      .int()
      .min(30)
      .max(60 * 24 * 7)
      .optional(),
  })
  .strict();

export const listChapterPagesAdminSchema = z
  .object({
    chapterId: z.string().uuid(),
  })
  .strict();

export const listMangaCoversAdminSchema = z
  .object({
    mangaId: z.string().uuid(),
  })
  .strict();
