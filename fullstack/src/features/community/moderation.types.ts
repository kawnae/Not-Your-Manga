import type {
  CommentStatus,
  ReportReason,
  ReportStatus,
} from "./comment.schemas.ts";
import type {
  ModerationActionType,
  ResolutionCode,
  UserModerationStatus,
} from "./moderation.schemas.ts";

export type AdminReportListItem = {
  id: string;
  commentId: string;
  commentBody: string;
  commentStatus: CommentStatus;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  resolutionCode: ResolutionCode | null;
  reporterUsername: string | null;
  authorUserId: string;
  authorUsername: string | null;
  mangaId: string | null;
  chapterId: string | null;
  createdAt: string;
  reviewedAt: string | null;
};

export type AdminReportListResult = {
  items: AdminReportListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminCommentListItem = {
  id: string;
  body: string;
  status: CommentStatus;
  isSpoiler: boolean;
  authorUserId: string;
  authorUsername: string | null;
  authorDisplayName: string | null;
  mangaId: string | null;
  chapterId: string | null;
  mangaTitle: string | null;
  reportCount: number;
  openReportCount: number;
  createdAt: string;
  moderatedAt: string | null;
  moderationReason: string | null;
};

export type AdminCommentListResult = {
  items: AdminCommentListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminUserListItem = {
  id: string;
  username: string | null;
  displayName: string | null;
  initial: string;
  role: "user" | "admin";
  status: UserModerationStatus;
  suspendedUntil: string | null;
  reasonCode: string | null;
  joinedAt: string;
  commentCount: number;
  openReportCountAgainst: number;
  lastModeratedAt: string | null;
};

export type AdminUserListResult = {
  items: AdminUserListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminUserDetail = AdminUserListItem & {
  internalNote: string | null;
  updatedBy: string | null;
};

export type ModerationAuditItem = {
  id: string;
  actorUserId: string;
  actorUsername: string | null;
  targetUserId: string | null;
  targetCommentId: string | null;
  targetReportId: string | null;
  actionType: ModerationActionType;
  reasonCode: string | null;
  createdAt: string;
};

export type ModerationAuditListResult = {
  items: ModerationAuditItem[];
  total: number;
  page: number;
  pageSize: number;
};
