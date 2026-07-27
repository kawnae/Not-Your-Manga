import { z } from "zod";

/**
 * Comment body rules (Task 15):
 * - Max 2000 chars after normalize (DB also enforces 1–2000 trimmed).
 * - Owners may edit indefinitely while status is `visible`.
 * - Plain text only — store as string; render as React text nodes (no HTML).
 */

export const COMMENT_STATUSES = [
  "visible",
  "hidden",
  "deleted_by_user",
  "removed_by_moderator",
] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

export const REPORT_REASONS = [
  "spam",
  "harassment",
  "hate_or_abuse",
  "sexual_content",
  "violence_or_threat",
  "personal_information",
  "copyright",
  "other",
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_STATUSES = [
  "open",
  "reviewing",
  "actioned",
  "dismissed",
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const commentStatusSchema = z.enum(COMMENT_STATUSES);
export const reportReasonSchema = z.enum(REPORT_REASONS);
export const reportStatusSchema = z.enum(REPORT_STATUSES);

const MAX_BODY = 2000;
const MAX_HTTP_LINKS = 5;
const HTTP_LINK_RE = /https?:\/\/[^\s]+/gi;

/** Reject null bytes and C0 controls except tab/newline. */
// eslint-disable-next-line no-control-regex -- intentional control-character rejection
const FORBIDDEN_CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

/**
 * Normalize comment body for storage validation.
 * Edits are allowed indefinitely for the owner while the comment stays visible.
 */
export function normalizeCommentBody(raw: string): string {
  let value = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  value = value.replace(/\n{3,}/g, "\n\n");
  return value.trim();
}

export const commentBodySchema = z.string().transform((value, ctx) => {
  if (FORBIDDEN_CONTROL_RE.test(value)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Comment contains invalid characters.",
    });
    return z.NEVER;
  }
  const normalized = normalizeCommentBody(value);
  if (normalized.length < 1) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Comment cannot be empty.",
    });
    return z.NEVER;
  }
  if (normalized.length > MAX_BODY) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Comment must be at most ${MAX_BODY} characters.`,
    });
    return z.NEVER;
  }
  const links = normalized.match(HTTP_LINK_RE) ?? [];
  if (links.length > MAX_HTTP_LINKS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Comments may include at most ${MAX_HTTP_LINKS} links.`,
    });
    return z.NEVER;
  }
  return normalized;
});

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

/**
 * Owner edit — body/is_spoiler only.
 * Edits are allowed indefinitely while the comment remains visible.
 */
export const commentEditInputSchema = z
  .object({
    commentId: z.string().uuid(),
    body: commentBodySchema,
    isSpoiler: z.boolean(),
  })
  .strict();

export const commentDeleteInputSchema = z
  .object({
    commentId: z.string().uuid(),
  })
  .strict();

/** Ordinary user report input — no reporter/status/reviewer fields. */
export const commentReportCreateInputSchema = z
  .object({
    commentId: z.string().uuid(),
    reason: reportReasonSchema,
    details: z
      .string()
      .trim()
      .max(2000)
      .optional()
      .nullable()
      .transform((value) => (value && value.length > 0 ? value : null)),
  })
  .strict();

export const listCommentsInputSchema = z
  .object({
    mangaId: z.string().uuid().optional(),
    chapterId: z.string().uuid().optional(),
    cursor: z
      .object({
        createdAt: z.string().min(1),
        id: z.string().uuid(),
      })
      .optional()
      .nullable(),
    limit: z.number().int().min(1).max(50).default(20),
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

export const getOwnReportStatusInputSchema = z
  .object({
    commentId: z.string().uuid(),
  })
  .strict();

export type CommentCreateInput = z.infer<typeof commentCreateInputSchema>;
export type CommentEditInput = z.infer<typeof commentEditInputSchema>;
export type CommentDeleteInput = z.infer<typeof commentDeleteInputSchema>;
export type CommentReportCreateInput = z.infer<
  typeof commentReportCreateInputSchema
>;
export type ListCommentsInput = z.infer<typeof listCommentsInputSchema>;
