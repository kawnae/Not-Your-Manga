import { z } from "zod";

export const COMMENT_STATUSES = ["visible", "hidden", "removed"] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const REPORT_REASONS = [
  "spam",
  "harassment",
  "hate_speech",
  "sexual_content",
  "violence",
  "spoiler",
  "illegal_content",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = [
  "open",
  "reviewed",
  "dismissed",
  "actioned",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const commentStatusSchema = z.enum(COMMENT_STATUSES);
export const reportReasonSchema = z.enum(REPORT_REASONS);
export const reportStatusSchema = z.enum(REPORT_STATUSES);

export const commentBodySchema = z.string().trim().min(1).max(4000);

/** Ordinary user create input — no user_id / status / moderation fields. */
export const commentCreateInputSchema = z
  .object({
    body: commentBodySchema,
    isSpoiler: z.boolean().default(false),
    mangaId: z.string().uuid().optional(),
    chapterId: z.string().uuid().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const hasManga = Boolean(value.mangaId);
    const hasChapter = Boolean(value.chapterId);
    if (hasManga === hasChapter) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide exactly one of mangaId or chapterId.",
      });
    }
  });

export const commentEditInputSchema = z
  .object({
    body: commentBodySchema,
    isSpoiler: z.boolean(),
  })
  .strict();

/** Ordinary user report input — no reporter/status/reviewer fields. */
export const commentReportCreateInputSchema = z
  .object({
    commentId: z.string().uuid(),
    reason: reportReasonSchema,
    details: z.string().trim().max(2000).optional().nullable(),
  })
  .strict();

export type CommentCreateInput = z.infer<typeof commentCreateInputSchema>;
export type CommentEditInput = z.infer<typeof commentEditInputSchema>;
export type CommentReportCreateInput = z.infer<
  typeof commentReportCreateInputSchema
>;
