import { z } from "zod";

export const UPLOAD_STATUSES = [
  "pending",
  "uploaded",
  "ready",
  "failed",
] as const;
export type UploadStatus = (typeof UPLOAD_STATUSES)[number];

export const uploadStatusSchema = z.enum(UPLOAD_STATUSES);

export const IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
] as const;

export const imageMimeTypeSchema = z.enum(IMAGE_MIME_TYPES);

export const r2ObjectKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(1024)
  .refine((value) => !value.includes("://"), "Object key must not be a URL.");

export const mediaFileNameSchema = z.string().trim().min(1).max(255);

export const mediaDimensionsSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  fileSizeBytes: z.number().int().positive(),
});

/** Metadata recorded after upload — no signed URLs, no uploader ID. */
export const mediaMetadataInputSchema = z
  .object({
    r2ObjectKey: r2ObjectKeySchema,
    fileName: mediaFileNameSchema,
    mimeType: imageMimeTypeSchema,
    fileSizeBytes: z.number().int().positive(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    uploadStatus: uploadStatusSchema,
    etag: z.string().trim().min(1).max(128).optional().nullable(),
    checksumSha256: z
      .string()
      .trim()
      .regex(/^[a-f0-9]{64}$/i)
      .optional()
      .nullable(),
  })
  .strict();

export const mangaCoverWriteInputSchema = mediaMetadataInputSchema
  .extend({
    mangaId: z.string().uuid(),
    isActive: z.boolean().default(false),
  })
  .strict();

export const chapterPageWriteInputSchema = mediaMetadataInputSchema
  .extend({
    chapterId: z.string().uuid(),
    pageNumber: z.number().int().positive(),
  })
  .strict();

export type MediaMetadataInput = z.infer<typeof mediaMetadataInputSchema>;
export type MangaCoverWriteInput = z.infer<typeof mangaCoverWriteInputSchema>;
export type ChapterPageWriteInput = z.infer<typeof chapterPageWriteInputSchema>;
