/**
 * Pure helpers for abandoned-upload cleanup selection and client messaging.
 * Object keys never leave the repository toward these helpers' outputs.
 */

export const ABANDONED_UPLOAD_STATUSES = [
  "pending",
  "uploaded",
  "failed",
] as const;

export type AbandonedUploadStatus = (typeof ABANDONED_UPLOAD_STATUSES)[number];

export type CleanupCandidateCover = {
  id: string;
  upload_status: string;
  is_active: boolean;
  intent_expires_at: string | null;
};

export type CleanupCandidatePage = {
  id: string;
  upload_status: string;
  intent_expires_at: string | null;
};

export type CleanupAbandonedCounts = {
  cancelledCovers: number;
  cancelledPages: number;
  deletedObjectsAttempted: number;
  failedCleanups: number;
};

/** Covers eligible for abandoned cleanup — never ready, never active. */
export function isEligibleAbandonedCover(
  row: CleanupCandidateCover,
  cutoffIso: string,
): boolean {
  if (row.is_active) return false;
  if (row.upload_status === "ready") return false;
  if (
    !ABANDONED_UPLOAD_STATUSES.includes(
      row.upload_status as AbandonedUploadStatus,
    )
  ) {
    return false;
  }
  if (!row.intent_expires_at) return false;
  return row.intent_expires_at < cutoffIso;
}

/** Pages eligible for abandoned cleanup — never ready / valid pages. */
export function isEligibleAbandonedPage(
  row: CleanupCandidatePage,
  cutoffIso: string,
): boolean {
  if (row.upload_status === "ready") return false;
  if (
    !ABANDONED_UPLOAD_STATUSES.includes(
      row.upload_status as AbandonedUploadStatus,
    )
  ) {
    return false;
  }
  if (!row.intent_expires_at) return false;
  return row.intent_expires_at < cutoffIso;
}

export function cleanupCutoffIso(
  olderThanMinutes: number,
  nowMs = Date.now(),
): string {
  return new Date(nowMs - olderThanMinutes * 60_000).toISOString();
}

export function totalCleaned(counts: CleanupAbandonedCounts): number {
  return counts.cancelledCovers + counts.cancelledPages;
}

export function formatCleanupResultMessage(
  counts: CleanupAbandonedCounts,
): string {
  const cleaned = totalCleaned(counts);
  if (cleaned === 0 && counts.failedCleanups === 0) {
    return "No abandoned uploads to clean up.";
  }
  if (counts.failedCleanups > 0 && cleaned === 0) {
    return "Could not clean up abandoned uploads. Try again later.";
  }
  const base =
    cleaned === 1
      ? "Cleaned up 1 abandoned upload."
      : `Cleaned up ${cleaned} abandoned uploads.`;
  if (counts.failedCleanups > 0) {
    return `${base} Some items could not be removed.`;
  }
  return base;
}

/** Query roots to invalidate after a successful/partial cleanup. */
export function cleanupInvalidationQueryKeys() {
  return {
    mediaAll: ["media"] as const,
    mediaOverview: ["media", "overview"] as const,
    adminCatalogueOverview: ["admin", "catalogue", "overview"] as const,
  } as const;
}

export function keysInvalidatedByAbandonedCleanup() {
  return {
    mediaOverview: true,
    mediaLists: true,
    adminOverview: true,
  } as const;
}

/** Ensure API payloads never expose object keys or other secrets. */
export function sanitizeCleanupResultForClient(
  counts: CleanupAbandonedCounts,
): CleanupAbandonedCounts {
  return {
    cancelledCovers: counts.cancelledCovers,
    cancelledPages: counts.cancelledPages,
    deletedObjectsAttempted: counts.deletedObjectsAttempted,
    failedCleanups: counts.failedCleanups,
  };
}

export function cleanupResultContainsSecrets(
  value: unknown,
  forbiddenSubstrings: string[],
): boolean {
  const serialized = JSON.stringify(value);
  return forbiddenSubstrings.some((part) => serialized.includes(part));
}
