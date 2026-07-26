import type { MediaAllowedMimeType } from "./media.constants.ts";

export type UploadStatus = "pending" | "uploaded" | "ready" | "failed";

export type PresignedUpload = {
  /** Sensitive bearer credential — clear from client state after use. */
  uploadUrl: string;
  requiredHeaders: {
    "Content-Type": MediaAllowedMimeType;
  };
  expiresAt: string;
};

export type CoverUploadIntent = {
  coverId: string;
  mangaId: string;
  upload: PresignedUpload;
};

export type ChapterPageUploadIntentItem = {
  clientId: string;
  pageId: string;
  pageNumber: number;
  upload: PresignedUpload;
};

export type ChapterPageUploadIntentBatch = {
  chapterId: string;
  items: ChapterPageUploadIntentItem[];
};

export type MediaCoverView = {
  id: string;
  mangaId: string;
  status: UploadStatus;
  isActive: boolean;
  mimeType: MediaAllowedMimeType | string;
  fileName: string;
  fileSizeBytes: number | null;
  width: number | null;
  height: number | null;
  /** Public or admin preview URL — never an R2 object key. */
  url: string;
  createdAt: string;
};

export type MediaPageView = {
  id: string;
  chapterId: string;
  pageNumber: number;
  status: UploadStatus;
  mimeType: MediaAllowedMimeType | string;
  fileName: string;
  fileSizeBytes: number | null;
  width: number | null;
  height: number | null;
  url: string;
  createdAt: string;
};

export type MediaOverviewMetrics = {
  readyCovers: number;
  pendingUploads: number;
  failedUploads: number;
  chaptersWithPages: number;
  chaptersWithoutPages: number;
  recentUploads: Array<{
    id: string;
    kind: "cover" | "page";
    status: UploadStatus;
    createdAt: string;
    label: string;
  }>;
};

export type FinalizeCoverResult = {
  cover: MediaCoverView;
};

export type FinalizePageBatchResult = {
  pages: MediaPageView[];
  failedPageIds: string[];
};

export type CleanupAbandonedResult = {
  cancelledCovers: number;
  cancelledPages: number;
  deletedObjectsAttempted: number;
  /** Rows that could not be removed after selection (metadata delete failures). */
  failedCleanups: number;
};
