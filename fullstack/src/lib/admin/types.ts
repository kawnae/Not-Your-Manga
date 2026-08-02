/** UI-only admin types. No database coupling. */

export type MangaStatus = "draft" | "ongoing" | "completed" | "hiatus";
export type MangaType = "manga" | "manhwa" | "manhua";
export type ChapterPublishStatus = "draft" | "published";
export type UploadPhase =
  | "idle"
  | "preparing"
  | "requesting_signed_urls"
  | "uploading_to_r2"
  | "recording_metadata"
  | "complete"
  | "failed";

export type CommentModerationStatus =
  | "visible"
  | "hidden"
  | "deleted_by_user"
  | "removed_by_moderator"
  | "reported";

export type AccountStatus = "active" | "suspended" | "banned";

export type AdminManga = {
  id: string;
  title: string;
  altTitle: string;
  slug: string;
  synopsis: string;
  author: string;
  artist: string;
  type: MangaType;
  status: MangaStatus;
  releaseYear: number;
  genres: string[];
  coverUrl: string;
  chapterCount: number;
  rating: number;
  updatedAt: string;
  latestChapterLabel: string;
};

export type AdminChapter = {
  id: string;
  mangaId: string;
  mangaTitle: string;
  number: number;
  title: string;
  volume: string | null;
  publishDate: string | null;
  status: ChapterPublishStatus;
  pageCount: number;
  uploadStatus: UploadPhase;
};

export type AdminUploadJob = {
  id: string;
  kind: "cover" | "chapter_pages";
  label: string;
  mangaTitle: string;
  chapterLabel?: string;
  progress: number;
  pageCount: number;
  status: UploadPhase;
  canRetry: boolean;
  updatedAt: string;
};

export type AdminActivityItem = {
  id: string;
  actor: string;
  action: string;
  target: string;
  timestamp: string;
  status: "success" | "warning" | "pending";
};

export type AdminComment = {
  id: string;
  authorUsername: string;
  authorDisplayName: string;
  body: string;
  mangaTitle: string;
  chapterLabel: string;
  reportReason: string;
  reportCount: number;
  createdAt: string;
  status: CommentModerationStatus;
};

export type AdminUser = {
  id: string;
  username: string;
  displayName: string;
  initial: string;
  status: AccountStatus;
  joinedAt: string;
  commentCount: number;
  reportCount: number;
  lastActive: string;
};

export type AdminMetric = {
  id: string;
  label: string;
  value: string;
  context: string;
  icon: "book" | "file" | "upload" | "flag" | "users";
};

export type AdminNavItem = {
  to:
    | "/admin"
    | "/admin/manga"
    | "/admin/chapters"
    | "/admin/uploads"
    | "/admin/comments"
    | "/admin/users"
    | "/admin/security";
  label: string;
  icon:
    | "overview"
    | "manga"
    | "chapters"
    | "uploads"
    | "comments"
    | "users"
    | "security";
};
