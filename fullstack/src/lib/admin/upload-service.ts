/**
 * Placeholder for future signed R2 upload flows (Task 5+).
 * UI may call these only to surface “not implemented” states —
 * never generate credentials or accept binary uploads through Start.
 */

export type CoverUploadPlan = {
  mangaId: string;
  fileName: string;
  contentType: string;
  byteSize: number;
};

export type ChapterPageUploadPlan = {
  mangaId: string;
  chapterId: string;
  files: Array<{
    fileName: string;
    contentType: string;
    byteSize: number;
    pageNumber: number;
  }>;
};

export type SignedUploadTarget = {
  uploadUrl: string;
  objectKey: string;
  headers: Record<string, string>;
};

export type SignedUploadService = {
  createCoverUploadTargets: (
    plan: CoverUploadPlan,
  ) => Promise<SignedUploadTarget>;
  createChapterPageUploadTargets: (
    plan: ChapterPageUploadPlan,
  ) => Promise<SignedUploadTarget[]>;
};

function notImplemented(feature: string): never {
  throw new Error(
    `${feature} is not available yet. Signed R2 uploads require Task 5 authorization and storage setup.`,
  );
}

export const signedUploadService: SignedUploadService = {
  createCoverUploadTargets() {
    return Promise.reject(notImplemented("Cover signed-upload URL generation"));
  },
  createChapterPageUploadTargets() {
    return Promise.reject(
      notImplemented("Chapter page signed-upload URL generation"),
    );
  },
};
