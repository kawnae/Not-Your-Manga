import type {
  CommentStatus,
  ReportReason,
  ReportStatus,
} from "./comment.schemas.ts";

export type CommentAuthor = {
  id: string;
  username: string | null;
  displayName: string | null;
};

export type PublicComment = {
  id: string;
  body: string;
  isSpoiler: boolean;
  mangaId: string | null;
  chapterId: string | null;
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
  status: CommentStatus;
  author: CommentAuthor;
  isOwn: boolean;
  /** True when the authenticated viewer has an open/reviewing report. */
  hasOpenReport: boolean;
};

export type CommentListResult = {
  items: PublicComment[];
  nextCursor: { createdAt: string; id: string } | null;
};

export type OwnReportStatus = {
  commentId: string;
  hasOpenReport: boolean;
  latestStatus: ReportStatus | null;
  latestReason: ReportReason | null;
};

export type CommunityAccessSummary = {
  status: "active" | "suspended" | "banned";
  suspendedUntil: string | null;
  isCommunityActive: boolean;
  isBanned: boolean;
};
