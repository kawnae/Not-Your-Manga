import { z } from "zod";

import {
  COMMENT_STATUSES,
  REPORT_REASONS,
  REPORT_STATUSES,
} from "./comment.schemas.ts";
import { MAX_SUSPENSION_MS, SUSPENSION_ERROR } from "./suspension-datetime.ts";

export const USER_MODERATION_STATUSES = [
  "active",
  "suspended",
  "banned",
] as const;
export type UserModerationStatus = (typeof USER_MODERATION_STATUSES)[number];

export const MODERATION_ACTION_TYPES = [
  "comment_hide",
  "comment_restore",
  "comment_remove",
  "report_start_review",
  "report_dismiss",
  "report_resolve",
  "user_warn",
  "user_suspend",
  "user_ban",
  "user_reinstate",
] as const;
export type ModerationActionType = (typeof MODERATION_ACTION_TYPES)[number];

export const RESOLUTION_CODES = [
  "no_violation",
  "warning_issued",
  "content_hidden",
  "content_removed",
  "comment_hidden",
  "comment_removed",
  "user_suspended",
  "user_banned",
  "duplicate",
  "other",
] as const;
export type ResolutionCode = (typeof RESOLUTION_CODES)[number];

export const COMMENT_MODERATE_ACTIONS = ["hide", "restore", "remove"] as const;
export const REPORT_RESOLVE_ACTIONS = [
  "start_review",
  "dismiss",
  "resolve",
] as const;
export const USER_MODERATE_ACTIONS = [
  "warn",
  "suspend",
  "ban",
  "reinstate",
] as const;

const internalNoteSchema = z
  .string()
  .trim()
  .min(3, "Internal note must be at least 3 characters.")
  .max(2000);

const reasonCodeSchema = z
  .string()
  .trim()
  .max(64)
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

export const listAdminReportsInputSchema = z
  .object({
    status: z.enum(REPORT_STATUSES).optional().nullable(),
    reason: z.enum(REPORT_REASONS).optional().nullable(),
    search: z.string().trim().max(100).optional().nullable(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const listAdminCommentsInputSchema = z
  .object({
    status: z.enum(COMMENT_STATUSES).optional().nullable(),
    search: z.string().trim().max(100).optional().nullable(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const listAdminUsersInputSchema = z
  .object({
    status: z.enum(USER_MODERATION_STATUSES).optional().nullable(),
    search: z.string().trim().max(100).optional().nullable(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const listModerationAuditInputSchema = z
  .object({
    targetUserId: z.string().uuid().optional().nullable(),
    targetCommentId: z.string().uuid().optional().nullable(),
    actionType: z.enum(MODERATION_ACTION_TYPES).optional().nullable(),
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(50).default(20),
  })
  .strict();

export const adminModerateCommentInputSchema = z
  .object({
    commentId: z.string().uuid(),
    action: z.enum(COMMENT_MODERATE_ACTIONS),
    reasonCode: reasonCodeSchema,
    internalNote: internalNoteSchema,
  })
  .strict();

export const adminResolveReportInputSchema = z
  .object({
    reportId: z.string().uuid(),
    action: z.enum(REPORT_RESOLVE_ACTIONS),
    resolutionCode: z.enum(RESOLUTION_CODES).optional().nullable(),
    internalNote: internalNoteSchema,
    commentAction: z.enum(["hide", "remove"]).optional().nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.action === "resolve" && !value.resolutionCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Resolution code is required when resolving a report.",
        path: ["resolutionCode"],
      });
    }
  });

export const adminSetUserModerationInputSchema = z
  .object({
    targetUserId: z.string().uuid(),
    action: z.enum(USER_MODERATE_ACTIONS),
    reasonCode: reasonCodeSchema,
    internalNote: internalNoteSchema,
    suspendedUntil: z.string().datetime({ offset: true }).optional().nullable(),
    /** Permanent ban confirmation — must equal "BAN". */
    banConfirmation: z.string().optional().nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.action === "suspend") {
      if (!value.suspendedUntil) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: SUSPENSION_ERROR.missing,
          path: ["suspendedUntil"],
        });
        return;
      }

      const untilMs = new Date(value.suspendedUntil).getTime();
      if (Number.isNaN(untilMs)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: SUSPENSION_ERROR.invalid,
          path: ["suspendedUntil"],
        });
        return;
      }

      if (untilMs <= Date.now()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: SUSPENSION_ERROR.past,
          path: ["suspendedUntil"],
        });
        return;
      }

      if (untilMs - Date.now() > MAX_SUSPENSION_MS) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: SUSPENSION_ERROR.tooLong,
          path: ["suspendedUntil"],
        });
      }
    }
    if (value.action === "ban" && value.banConfirmation !== "BAN") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Type BAN to confirm a permanent ban.",
        path: ["banConfirmation"],
      });
    }
  });

export const adminUserIdInputSchema = z
  .object({
    userId: z.string().uuid(),
  })
  .strict();

export type ListAdminReportsInput = z.infer<typeof listAdminReportsInputSchema>;
export type ListAdminCommentsInput = z.infer<
  typeof listAdminCommentsInputSchema
>;
export type ListAdminUsersInput = z.infer<typeof listAdminUsersInputSchema>;
export type ListModerationAuditInput = z.infer<
  typeof listModerationAuditInputSchema
>;
export type AdminModerateCommentInput = z.infer<
  typeof adminModerateCommentInputSchema
>;
export type AdminResolveReportInput = z.infer<
  typeof adminResolveReportInputSchema
>;
export type AdminSetUserModerationInput = z.infer<
  typeof adminSetUserModerationInputSchema
>;
