/**
 * Safe diagnostics for abandoned-upload cleanup.
 * Never log object keys, URLs, filenames, tokens, credentials, or user IDs.
 */

export type MediaCleanupFailureStage =
  "r2_delete" | "metadata_delete" | "selection";

export type MediaCleanupFailureLog = {
  event: "media_cleanup_failed";
  mediaKind: "cover" | "page";
  stage: MediaCleanupFailureStage;
  supabaseCode: string | null;
};

export type MediaCleanupCompleteLog = {
  event: "media_cleanup_complete";
  cancelledCovers: number;
  cancelledPages: number;
  deletedObjectsAttempted: number;
  failedCleanups: number;
};

export function buildMediaCleanupFailureLog(input: {
  mediaKind: "cover" | "page";
  stage: MediaCleanupFailureStage;
  supabaseCode?: string | null;
}): MediaCleanupFailureLog {
  return {
    event: "media_cleanup_failed",
    mediaKind: input.mediaKind,
    stage: input.stage,
    supabaseCode: input.supabaseCode ?? null,
  };
}

export function logMediaCleanupFailure(input: {
  mediaKind: "cover" | "page";
  stage: MediaCleanupFailureStage;
  supabaseCode?: string | null;
}): MediaCleanupFailureLog {
  const entry = buildMediaCleanupFailureLog(input);
  console.info(JSON.stringify(entry));
  return entry;
}

export function buildMediaCleanupCompleteLog(
  counts: Omit<MediaCleanupCompleteLog, "event">,
): MediaCleanupCompleteLog {
  return {
    event: "media_cleanup_complete",
    cancelledCovers: counts.cancelledCovers,
    cancelledPages: counts.cancelledPages,
    deletedObjectsAttempted: counts.deletedObjectsAttempted,
    failedCleanups: counts.failedCleanups,
  };
}

export function logMediaCleanupComplete(
  counts: Omit<MediaCleanupCompleteLog, "event">,
): MediaCleanupCompleteLog {
  const entry = buildMediaCleanupCompleteLog(counts);
  console.info(JSON.stringify(entry));
  return entry;
}
