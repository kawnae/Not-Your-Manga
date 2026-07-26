import { createClient } from "@/lib/supabase/server.server";
import { assertAuthRateLimit } from "@/lib/auth/rate-limit.server";

import {
  UPLOAD_INTENT_TTL_SECONDS,
  type MediaAllowedMimeType,
} from "./media.constants.ts";
import {
  mediaCleanupFailed,
  mediaExpiredIntent,
  mediaFileTooLarge,
  mediaFinalizationFailed,
  mediaIncompleteBatch,
  mediaMissingObject,
  mediaNotFound,
  mediaPromotionFailed,
  mediaUnexpected,
  mediaValidation,
  type MediaError,
} from "./media.errors.ts";
import {
  probeImageFromRangedObject,
  validateProbedImage,
} from "./image-metadata.server.ts";
import {
  buildFinalizeChapterPageRpcArgs,
  buildFinalizeCoverRpcArgs,
} from "./media.finalize-args.ts";
import {
  ABANDONED_UPLOAD_STATUSES,
  cleanupCutoffIso,
  sanitizeCleanupResultForClient,
} from "./media.cleanup.ts";
import {
  logMediaCleanupComplete,
  logMediaCleanupFailure,
} from "./media.cleanup-diagnostics.ts";
import {
  logMediaFinalizeFailure,
  safeSupabaseErrorCode,
} from "./media.finalize-diagnostics.ts";
import {
  adminCoverPreviewUrl,
  adminPagePreviewUrl,
  buildFinalCoverKey,
  buildFinalPageKey,
  buildStagingCoverKey,
  buildStagingPageKey,
  newUploadId,
  publicCoverUrl,
  publicPageUrl,
} from "./media.keys.ts";
import type {
  CleanupAbandonedResult,
  CoverUploadIntent,
  ChapterPageUploadIntentBatch,
  FinalizeCoverResult,
  FinalizePageBatchResult,
  MediaCoverView,
  MediaOverviewMetrics,
  MediaPageView,
  PresignedUpload,
} from "./media.types.ts";
import { createPresignedPutUrl, type R2Adapter } from "./r2.server.ts";
import {
  requireMediaBucketAdapter,
  requireR2SigningConfig,
} from "./r2-env.server.ts";

type SupabaseClient = ReturnType<typeof createClient>;

type CoverRow = {
  id: string;
  manga_id: string;
  r2_object_key: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number | null;
  width: number | null;
  height: number | null;
  upload_status: string;
  is_active: boolean;
  etag: string | null;
  intent_expires_at: string | null;
  created_at: string;
};

type PageRow = {
  id: string;
  chapter_id: string;
  page_number: number;
  r2_object_key: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number | null;
  width: number | null;
  height: number | null;
  upload_status: string;
  etag: string | null;
  intent_expires_at: string | null;
  created_at: string;
};

let testAdapter: R2Adapter | null = null;

export function setMediaR2AdapterForTests(adapter: R2Adapter | null) {
  testAdapter = adapter;
}

export function resetMediaR2AdapterForTests() {
  testAdapter = null;
}

async function r2(): Promise<R2Adapter> {
  if (testAdapter) return testAdapter;
  return requireMediaBucketAdapter();
}

function mapDbError(error: unknown): MediaError {
  const message =
    typeof error === "object" &&
    error &&
    "message" in error &&
    typeof (error as { message: unknown }).message === "string"
      ? (error as { message: string }).message.toLowerCase()
      : "";
  if (message.includes("forbidden")) {
    return mediaValidation(
      "Administrator access with verified MFA is required.",
    );
  }
  if (message.includes("duplicate") || message.includes("23505")) {
    return mediaValidation("A conflicting media row already exists.");
  }
  if (message.includes("not_found") || message.includes("p0002")) {
    return mediaNotFound();
  }
  return mediaUnexpected();
}

function toCoverView(row: CoverRow, preview = false): MediaCoverView {
  return {
    id: row.id,
    mangaId: row.manga_id,
    status: row.upload_status as MediaCoverView["status"],
    isActive: row.is_active,
    mimeType: row.mime_type,
    fileName: row.file_name,
    fileSizeBytes: row.file_size_bytes,
    width: row.width,
    height: row.height,
    url: preview ? adminCoverPreviewUrl(row.id) : publicCoverUrl(row.id),
    createdAt: row.created_at,
  };
}

function toPageView(row: PageRow, preview = false): MediaPageView {
  return {
    id: row.id,
    chapterId: row.chapter_id,
    pageNumber: row.page_number,
    status: row.upload_status as MediaPageView["status"],
    mimeType: row.mime_type,
    fileName: row.file_name,
    fileSizeBytes: row.file_size_bytes,
    width: row.width,
    height: row.height,
    url: preview ? adminPagePreviewUrl(row.id) : publicPageUrl(row.id),
    createdAt: row.created_at,
  };
}

async function signPut(
  objectKey: string,
  contentType: MediaAllowedMimeType,
): Promise<PresignedUpload> {
  const config = await requireR2SigningConfig();
  const signed = await createPresignedPutUrl({
    config,
    objectKey,
    contentType,
  });
  if ("error" in signed) throw signed.error;
  return {
    uploadUrl: signed.uploadUrl,
    requiredHeaders: { "Content-Type": contentType },
    expiresAt: signed.expiresAt.toISOString(),
  };
}

export async function verifyAndProbe(input: {
  stagingKey: string;
  declaredMime: MediaAllowedMimeType;
  claimedBytes: number;
  requireCoverRatio?: boolean;
}): Promise<{
  size: number;
  etag: string | null;
  width: number;
  height: number;
  mime: MediaAllowedMimeType;
}> {
  const adapter = await r2();
  const head = await adapter.head(input.stagingKey);
  if (!head) throw mediaMissingObject();
  if (head.size <= 0) throw mediaValidation("Uploaded file is empty.");
  if (head.size > input.claimedBytes * 1.05 + 1024) {
    throw mediaFileTooLarge();
  }
  const probed = await probeImageFromRangedObject({
    objectSize: head.size,
    getRange: (start, endInclusive) =>
      adapter.getRange(input.stagingKey, start, endInclusive),
  });
  const invalid = validateProbedImage({
    probed,
    declaredMime: input.declaredMime,
    requireCoverRatio: input.requireCoverRatio,
  });
  if (invalid) throw invalid;
  return {
    size: head.size,
    etag: head.etag,
    width: probed.width,
    height: probed.height,
    mime: probed.mime,
  };
}

export async function createCoverUploadIntent(input: {
  mangaId: string;
  fileName: string;
  contentType: MediaAllowedMimeType;
  byteSize: number;
  activateOnReady: boolean;
}): Promise<CoverUploadIntent & { activateOnReady: boolean }> {
  assertAuthRateLimit("media-cover-intent", input.mangaId);
  const uploadId = newUploadId();
  const staging = buildStagingCoverKey({
    mangaId: input.mangaId,
    uploadId,
    mime: input.contentType,
  });
  if ("error" in staging) throw staging.error;

  const expiresAt = new Date(
    Date.now() + UPLOAD_INTENT_TTL_SECONDS * 1000,
  ).toISOString();
  const supabase = createClient();
  const { data, error } = await supabase.rpc("admin_reserve_cover_upload", {
    p_manga_id: input.mangaId,
    p_r2_object_key: staging.key,
    p_file_name: input.fileName,
    p_mime_type: input.contentType,
    p_claimed_bytes: input.byteSize,
    p_intent_expires_at: expiresAt,
  });
  if (error || !data) throw mapDbError(error ?? mediaUnexpected());
  const row = data as CoverRow;
  const upload = await signPut(staging.key, input.contentType);
  return {
    coverId: row.id,
    mangaId: row.manga_id,
    upload,
    activateOnReady: input.activateOnReady,
  };
}

export async function finalizeCoverUpload(input: {
  coverId: string;
  activateOnReady?: boolean;
}): Promise<FinalizeCoverResult> {
  assertAuthRateLimit("media-cover-finalize", input.coverId);
  const supabase = createClient();
  const { data: existing, error: loadError } = await supabase
    .from("manga_covers")
    .select("*")
    .eq("id", input.coverId)
    .maybeSingle();
  if (loadError) throw mapDbError(loadError);
  if (!existing) throw mediaNotFound("Cover upload not found.");
  const row = existing as CoverRow;
  if (
    row.intent_expires_at &&
    new Date(row.intent_expires_at).getTime() < Date.now()
  ) {
    throw mediaExpiredIntent();
  }
  if (!["pending", "uploaded", "failed"].includes(row.upload_status)) {
    throw mediaValidation("Cover is not awaiting finalization.");
  }

  const probed = await verifyAndProbe({
    stagingKey: row.r2_object_key,
    declaredMime: row.mime_type as MediaAllowedMimeType,
    claimedBytes: row.file_size_bytes ?? Number.MAX_SAFE_INTEGER,
    requireCoverRatio: true,
  });

  const finalKey = buildFinalCoverKey({
    mangaId: row.manga_id,
    coverId: row.id,
    mime: probed.mime,
  });
  if ("error" in finalKey) throw finalKey.error;

  const adapter = await r2();
  try {
    await adapter.copy(row.r2_object_key, finalKey.key);
  } catch {
    logMediaFinalizeFailure({
      mediaKind: "cover",
      stage: "r2_promotion",
    });
    throw mediaPromotionFailed();
  }

  const activate = input.activateOnReady ?? true;
  const finalizeArgs = buildFinalizeCoverRpcArgs({
    coverId: row.id,
    finalObjectKey: finalKey.key,
    fileSizeBytes: probed.size,
    width: probed.width,
    height: probed.height,
    etag: probed.etag,
    activate,
  });
  const { data: finalized, error: finalizeError } = await supabase.rpc(
    "admin_finalize_cover_upload",
    finalizeArgs,
  );
  if (finalizeError || !finalized) {
    logMediaFinalizeFailure({
      mediaKind: "cover",
      stage: "database_finalization",
      supabaseCode: safeSupabaseErrorCode(finalizeError),
    });
    try {
      await adapter.delete(finalKey.key);
    } catch {
      logMediaFinalizeFailure({
        mediaKind: "cover",
        stage: "cleanup",
      });
    }
    throw mediaFinalizationFailed();
  }

  try {
    await adapter.delete(row.r2_object_key);
  } catch {
    logMediaFinalizeFailure({
      mediaKind: "cover",
      stage: "cleanup",
    });
  }

  return { cover: toCoverView(finalized as CoverRow, true) };
}

export async function createChapterPageUploadIntentBatch(input: {
  chapterId: string;
  files: Array<{
    clientId: string;
    fileName: string;
    contentType: MediaAllowedMimeType;
    byteSize: number;
    pageNumber: number;
  }>;
}): Promise<ChapterPageUploadIntentBatch> {
  assertAuthRateLimit("media-page-intent", input.chapterId);
  const supabase = createClient();
  const { data: chapter, error: chapterError } = await supabase
    .from("chapters")
    .select("id, manga_id")
    .eq("id", input.chapterId)
    .maybeSingle();
  if (chapterError) throw mapDbError(chapterError);
  if (!chapter) throw mediaNotFound("Chapter not found.");

  const expiresAt = new Date(
    Date.now() + UPLOAD_INTENT_TTL_SECONDS * 1000,
  ).toISOString();
  const prepared = input.files.map((file) => {
    const uploadId = newUploadId();
    const staging = buildStagingPageKey({
      chapterId: input.chapterId,
      uploadId,
      mime: file.contentType,
    });
    if ("error" in staging) throw staging.error;
    return { file, uploadId, stagingKey: staging.key };
  });

  const { data, error } = await supabase.rpc(
    "admin_reserve_chapter_page_uploads",
    {
      p_chapter_id: input.chapterId,
      p_pages: prepared.map((p) => ({
        page_number: p.file.pageNumber,
        r2_object_key: p.stagingKey,
        file_name: p.file.fileName,
        mime_type: p.file.contentType,
        claimed_bytes: p.file.byteSize,
      })),
      p_intent_expires_at: expiresAt,
    },
  );
  if (error || !data) throw mapDbError(error ?? mediaUnexpected());
  const rows = data as PageRow[];

  const items = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i]!;
    const file = input.files[i]!;
    const upload = await signPut(row.r2_object_key, file.contentType);
    items.push({
      clientId: file.clientId,
      pageId: row.id,
      pageNumber: row.page_number,
      upload,
    });
  }

  return { chapterId: input.chapterId, items };
}

export async function finalizeChapterPageUploadBatch(input: {
  chapterId: string;
  pageIds: string[];
}): Promise<FinalizePageBatchResult> {
  assertAuthRateLimit("media-page-finalize", input.chapterId);
  const supabase = createClient();
  const { data: chapter, error: chapterError } = await supabase
    .from("chapters")
    .select("id, manga_id")
    .eq("id", input.chapterId)
    .maybeSingle();
  if (chapterError) throw mapDbError(chapterError);
  if (!chapter) throw mediaNotFound("Chapter not found.");

  const pages: MediaPageView[] = [];
  const failedPageIds: string[] = [];
  const adapter = await r2();

  for (const pageId of input.pageIds) {
    try {
      const { data: existing, error } = await supabase
        .from("chapter_pages")
        .select("*")
        .eq("id", pageId)
        .eq("chapter_id", input.chapterId)
        .maybeSingle();
      if (error || !existing) {
        failedPageIds.push(pageId);
        continue;
      }
      const row = existing as PageRow;
      if (
        row.intent_expires_at &&
        new Date(row.intent_expires_at).getTime() < Date.now()
      ) {
        failedPageIds.push(pageId);
        continue;
      }
      const probed = await verifyAndProbe({
        stagingKey: row.r2_object_key,
        declaredMime: row.mime_type as MediaAllowedMimeType,
        claimedBytes: row.file_size_bytes ?? Number.MAX_SAFE_INTEGER,
      });
      const finalKey = buildFinalPageKey({
        mangaId: chapter.manga_id,
        chapterId: input.chapterId,
        pageId: row.id,
        mime: probed.mime,
      });
      if ("error" in finalKey) {
        failedPageIds.push(pageId);
        continue;
      }
      try {
        await adapter.copy(row.r2_object_key, finalKey.key);
      } catch {
        logMediaFinalizeFailure({
          mediaKind: "page",
          stage: "r2_promotion",
        });
        failedPageIds.push(pageId);
        continue;
      }
      const finalizeArgs = buildFinalizeChapterPageRpcArgs({
        pageId: row.id,
        finalObjectKey: finalKey.key,
        fileSizeBytes: probed.size,
        width: probed.width,
        height: probed.height,
        etag: probed.etag,
      });
      const { data: finalized, error: finalizeError } = await supabase.rpc(
        "admin_finalize_chapter_page_upload",
        finalizeArgs,
      );
      if (finalizeError || !finalized) {
        logMediaFinalizeFailure({
          mediaKind: "page",
          stage: "database_finalization",
          supabaseCode: safeSupabaseErrorCode(finalizeError),
        });
        try {
          await adapter.delete(finalKey.key);
        } catch {
          logMediaFinalizeFailure({
            mediaKind: "page",
            stage: "cleanup",
          });
        }
        failedPageIds.push(pageId);
        continue;
      }
      try {
        await adapter.delete(row.r2_object_key);
      } catch {
        logMediaFinalizeFailure({
          mediaKind: "page",
          stage: "cleanup",
        });
      }
      pages.push(toPageView(finalized as PageRow, true));
    } catch {
      failedPageIds.push(pageId);
    }
  }

  if (pages.length === 0 && failedPageIds.length > 0) {
    throw mediaIncompleteBatch();
  }

  return { pages, failedPageIds };
}

export async function cancelMediaUpload(input: {
  kind: "cover" | "page";
  id: string;
}): Promise<{ cancelled: true }> {
  assertAuthRateLimit("media-cancel", input.id);
  const supabase = createClient();
  const adapter = await r2();
  if (input.kind === "cover") {
    const { data, error } = await supabase
      .from("manga_covers")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();
    if (error) throw mapDbError(error);
    if (!data) throw mediaNotFound();
    const row = data as CoverRow;
    if (row.upload_status === "ready") {
      throw mediaValidation(
        "Cannot cancel a completed upload. Delete it instead.",
      );
    }
    try {
      await adapter.delete(row.r2_object_key);
    } catch {
      throw mediaCleanupFailed();
    }
    const { error: delError } = await supabase
      .from("manga_covers")
      .delete()
      .eq("id", input.id);
    if (delError) throw mapDbError(delError);
    return { cancelled: true };
  }

  const { data, error } = await supabase
    .from("chapter_pages")
    .select("*")
    .eq("id", input.id)
    .maybeSingle();
  if (error) throw mapDbError(error);
  if (!data) throw mediaNotFound();
  const row = data as PageRow;
  if (row.upload_status === "ready") {
    throw mediaValidation(
      "Cannot cancel a completed upload. Delete it instead.",
    );
  }
  try {
    await adapter.delete(row.r2_object_key);
  } catch {
    throw mediaCleanupFailed();
  }
  const { error: delError } = await supabase
    .from("chapter_pages")
    .delete()
    .eq("id", input.id);
  if (delError) throw mapDbError(delError);
  return { cancelled: true };
}

export async function retryFailedMediaUpload(input: {
  kind: "cover" | "page";
  id: string;
  fileName: string;
  contentType: MediaAllowedMimeType;
  byteSize: number;
}): Promise<CoverUploadIntent | ChapterPageUploadIntentBatch> {
  assertAuthRateLimit("media-retry", input.id);
  const supabase = createClient();
  const adapter = await r2();

  if (input.kind === "cover") {
    const { data, error } = await supabase
      .from("manga_covers")
      .select("*")
      .eq("id", input.id)
      .maybeSingle();
    if (error) throw mapDbError(error);
    if (!data) throw mediaNotFound();
    const row = data as CoverRow;
    if (row.upload_status !== "failed") {
      throw mediaValidation("Only failed uploads can be retried.");
    }
    // Stale staging object cleanup is best-effort; the abandoned-upload
    // sweep will remove any leftovers this misses.
    try {
      await adapter.delete(row.r2_object_key);
    } catch {
      /* best-effort */
    }
    const { error: delError } = await supabase
      .from("manga_covers")
      .delete()
      .eq("id", input.id);
    if (delError) throw mapDbError(delError);
    return createCoverUploadIntent({
      mangaId: row.manga_id,
      fileName: input.fileName,
      contentType: input.contentType,
      byteSize: input.byteSize,
      activateOnReady: row.is_active,
    });
  }

  const { data, error } = await supabase
    .from("chapter_pages")
    .select("*")
    .eq("id", input.id)
    .maybeSingle();
  if (error) throw mapDbError(error);
  if (!data) throw mediaNotFound();
  const row = data as PageRow;
  if (row.upload_status !== "failed") {
    throw mediaValidation("Only failed uploads can be retried.");
  }
  try {
    await adapter.delete(row.r2_object_key);
  } catch {
    /* best-effort */
  }
  const { error: delError } = await supabase
    .from("chapter_pages")
    .delete()
    .eq("id", input.id);
  if (delError) throw mapDbError(delError);
  return createChapterPageUploadIntentBatch({
    chapterId: row.chapter_id,
    files: [
      {
        clientId: input.id,
        fileName: input.fileName,
        contentType: input.contentType,
        byteSize: input.byteSize,
        pageNumber: row.page_number,
      },
    ],
  });
}

export async function activateCover(coverId: string): Promise<MediaCoverView> {
  assertAuthRateLimit("media-activate-cover", coverId);
  const supabase = createClient();
  const { data, error } = await supabase.rpc("admin_activate_cover", {
    p_cover_id: coverId,
  });
  if (error || !data) throw mapDbError(error ?? mediaUnexpected());
  return toCoverView(data as CoverRow, true);
}

export async function deleteCover(coverId: string): Promise<{ deleted: true }> {
  assertAuthRateLimit("media-delete-cover", coverId);
  const supabase = createClient();
  const adapter = await r2();
  const { data, error } = await supabase
    .from("manga_covers")
    .select("*")
    .eq("id", coverId)
    .maybeSingle();
  if (error) throw mapDbError(error);
  if (!data) throw mediaNotFound();
  const row = data as CoverRow;
  if (row.is_active) {
    throw mediaValidation(
      "Deactivate or replace the cover before deleting it.",
    );
  }
  try {
    await adapter.delete(row.r2_object_key);
  } catch {
    throw mediaCleanupFailed();
  }
  const { error: delError } = await supabase
    .from("manga_covers")
    .delete()
    .eq("id", coverId);
  if (delError) throw mapDbError(delError);
  return { deleted: true };
}

export async function deleteChapterPage(
  pageId: string,
): Promise<{ deleted: true }> {
  assertAuthRateLimit("media-delete-page", pageId);
  const supabase = createClient();
  const adapter = await r2();
  const { data, error } = await supabase
    .from("chapter_pages")
    .select("*")
    .eq("id", pageId)
    .maybeSingle();
  if (error) throw mapDbError(error);
  if (!data) throw mediaNotFound();
  const row = data as PageRow;
  try {
    await adapter.delete(row.r2_object_key);
  } catch {
    throw mediaCleanupFailed();
  }
  const { error: delError } = await supabase
    .from("chapter_pages")
    .delete()
    .eq("id", pageId);
  if (delError) throw mapDbError(delError);
  return { deleted: true };
}

export async function reorderChapterPages(input: {
  chapterId: string;
  orderedPageIds: string[];
}): Promise<MediaPageView[]> {
  assertAuthRateLimit("media-reorder-pages", input.chapterId);
  const supabase = createClient();
  const { data, error } = await supabase.rpc("admin_reorder_chapter_pages", {
    p_chapter_id: input.chapterId,
    p_ordered_page_ids: input.orderedPageIds,
  });
  if (error || !data) throw mapDbError(error ?? mediaUnexpected());
  return (data as PageRow[]).map((row) => toPageView(row, true));
}

export async function listMangaCoversAdmin(
  mangaId: string,
): Promise<MediaCoverView[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("manga_covers")
    .select("*")
    .eq("manga_id", mangaId)
    .order("created_at", { ascending: false });
  if (error) throw mapDbError(error);
  return ((data ?? []) as CoverRow[]).map((row) => toCoverView(row, true));
}

export async function listChapterPagesAdmin(
  chapterId: string,
): Promise<MediaPageView[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("chapter_pages")
    .select("*")
    .eq("chapter_id", chapterId)
    .order("page_number", { ascending: true });
  if (error) throw mapDbError(error);
  return ((data ?? []) as PageRow[]).map((row) => toPageView(row, true));
}

export async function getMediaOverviewMetrics(): Promise<MediaOverviewMetrics> {
  const supabase = createClient();
  const [
    readyCovers,
    pendingCovers,
    pendingPages,
    failedCovers,
    failedPages,
    chapters,
    pages,
  ] = await Promise.all([
    supabase
      .from("manga_covers")
      .select("id", { count: "exact", head: true })
      .eq("upload_status", "ready"),
    supabase
      .from("manga_covers")
      .select("id", { count: "exact", head: true })
      .in("upload_status", ["pending", "uploaded"]),
    supabase
      .from("chapter_pages")
      .select("id", { count: "exact", head: true })
      .in("upload_status", ["pending", "uploaded"]),
    supabase
      .from("manga_covers")
      .select("id", { count: "exact", head: true })
      .eq("upload_status", "failed"),
    supabase
      .from("chapter_pages")
      .select("id", { count: "exact", head: true })
      .eq("upload_status", "failed"),
    supabase.from("chapters").select("id"),
    supabase
      .from("chapter_pages")
      .select("chapter_id")
      .eq("upload_status", "ready"),
  ]);

  const chapterIds = new Set((chapters.data ?? []).map((c) => c.id));
  const withPages = new Set(
    (pages.data ?? []).map((p) => p.chapter_id as string),
  );
  let chaptersWithPages = 0;
  for (const id of withPages) {
    if (chapterIds.has(id)) chaptersWithPages += 1;
  }

  const { data: recentCovers } = await supabase
    .from("manga_covers")
    .select("id, upload_status, created_at, file_name")
    .order("created_at", { ascending: false })
    .limit(8);
  const { data: recentPages } = await supabase
    .from("chapter_pages")
    .select("id, upload_status, created_at, file_name")
    .order("created_at", { ascending: false })
    .limit(8);

  const recentUploads = [
    ...(
      (recentCovers ?? []) as Array<{
        id: string;
        upload_status: string;
        created_at: string;
        file_name: string;
      }>
    ).map((row) => ({
      id: row.id,
      kind: "cover" as const,
      status: row.upload_status as MediaCoverView["status"],
      createdAt: row.created_at,
      label: row.file_name,
    })),
    ...(
      (recentPages ?? []) as Array<{
        id: string;
        upload_status: string;
        created_at: string;
        file_name: string;
      }>
    ).map((row) => ({
      id: row.id,
      kind: "page" as const,
      status: row.upload_status as MediaCoverView["status"],
      createdAt: row.created_at,
      label: row.file_name,
    })),
  ]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10);

  return {
    readyCovers: readyCovers.count ?? 0,
    pendingUploads: (pendingCovers.count ?? 0) + (pendingPages.count ?? 0),
    failedUploads: (failedCovers.count ?? 0) + (failedPages.count ?? 0),
    chaptersWithPages,
    chaptersWithoutPages: Math.max(0, chapterIds.size - chaptersWithPages),
    recentUploads,
  };
}

export async function cleanupAbandonedUploads(input?: {
  olderThanMinutes?: number;
}): Promise<CleanupAbandonedResult> {
  assertAuthRateLimit("media-cleanup", "admin");
  const minutes = input?.olderThanMinutes ?? 60;
  const cutoff = cleanupCutoffIso(minutes);
  const supabase = createClient();
  const adapter = await r2();

  const { data: covers, error: coversError } = await supabase
    .from("manga_covers")
    .select("id, upload_status, is_active, intent_expires_at, r2_object_key")
    .in("upload_status", [...ABANDONED_UPLOAD_STATUSES])
    .eq("is_active", false)
    .not("intent_expires_at", "is", null)
    .lt("intent_expires_at", cutoff);
  if (coversError) {
    logMediaCleanupFailure({
      mediaKind: "cover",
      stage: "selection",
      supabaseCode: safeSupabaseErrorCode(coversError),
    });
    throw mapDbError(coversError);
  }

  const { data: pages, error: pagesError } = await supabase
    .from("chapter_pages")
    .select("id, upload_status, intent_expires_at, r2_object_key")
    .in("upload_status", [...ABANDONED_UPLOAD_STATUSES])
    .not("intent_expires_at", "is", null)
    .lt("intent_expires_at", cutoff);
  if (pagesError) {
    logMediaCleanupFailure({
      mediaKind: "page",
      stage: "selection",
      supabaseCode: safeSupabaseErrorCode(pagesError),
    });
    throw mapDbError(pagesError);
  }

  let cancelledCovers = 0;
  let cancelledPages = 0;
  let deletedObjectsAttempted = 0;
  let failedCleanups = 0;

  for (const row of (covers ?? []) as Array<
    Pick<
      CoverRow,
      | "id"
      | "upload_status"
      | "is_active"
      | "intent_expires_at"
      | "r2_object_key"
    >
  >) {
    // Defense-in-depth — never touch ready or active covers.
    if (row.upload_status === "ready" || row.is_active) continue;

    deletedObjectsAttempted += 1;
    try {
      await adapter.delete(row.r2_object_key);
    } catch {
      logMediaCleanupFailure({
        mediaKind: "cover",
        stage: "r2_delete",
      });
    }

    const { error: delError, count } = await supabase
      .from("manga_covers")
      .delete({ count: "exact" })
      .eq("id", row.id)
      .in("upload_status", [...ABANDONED_UPLOAD_STATUSES])
      .eq("is_active", false);
    if (delError || !count) {
      failedCleanups += 1;
      logMediaCleanupFailure({
        mediaKind: "cover",
        stage: "metadata_delete",
        supabaseCode: safeSupabaseErrorCode(delError),
      });
      continue;
    }
    cancelledCovers += 1;
  }

  for (const row of (pages ?? []) as Array<
    Pick<
      PageRow,
      "id" | "upload_status" | "intent_expires_at" | "r2_object_key"
    >
  >) {
    if (row.upload_status === "ready") continue;

    deletedObjectsAttempted += 1;
    try {
      await adapter.delete(row.r2_object_key);
    } catch {
      logMediaCleanupFailure({
        mediaKind: "page",
        stage: "r2_delete",
      });
    }

    const { error: delError, count } = await supabase
      .from("chapter_pages")
      .delete({ count: "exact" })
      .eq("id", row.id)
      .in("upload_status", [...ABANDONED_UPLOAD_STATUSES]);
    if (delError || !count) {
      failedCleanups += 1;
      logMediaCleanupFailure({
        mediaKind: "page",
        stage: "metadata_delete",
        supabaseCode: safeSupabaseErrorCode(delError),
      });
      continue;
    }
    cancelledPages += 1;
  }

  const result = sanitizeCleanupResultForClient({
    cancelledCovers,
    cancelledPages,
    deletedObjectsAttempted,
    failedCleanups,
  });
  logMediaCleanupComplete(result);
  return result;
}

/**
 * RLS already scopes public reads to ready+active+published rows, and
 * publicly-readable chapters — these checks are defense-in-depth so an
 * admin's own session (which can bypass RLS via is_admin()) can't make the
 * plain, non-preview URL behave differently than it would for a reader.
 */
async function isMangaPublished(
  supabase: SupabaseClient,
  mangaId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("manga")
    .select("publication_status")
    .eq("id", mangaId)
    .maybeSingle();
  if (error || !data) return false;
  return data.publication_status === "published";
}

async function isChapterPubliclyReadable(
  supabase: SupabaseClient,
  chapterId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("chapters")
    .select("publication_status, manga_id")
    .eq("id", chapterId)
    .maybeSingle();
  if (error || !data || data.publication_status !== "published") {
    return false;
  }
  return isMangaPublished(supabase, data.manga_id);
}

/** Internal serve helper — object key never leaves this module toward clients. */
export async function loadCoverObjectForServe(
  coverId: string,
  options: { previewAdmin: boolean },
): Promise<{
  objectKey: string;
  mimeType: string;
  etag: string | null;
  fileSizeBytes: number | null;
} | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("manga_covers")
    .select(
      "id, r2_object_key, mime_type, etag, file_size_bytes, upload_status, is_active, manga_id",
    )
    .eq("id", coverId)
    .maybeSingle();
  if (error || !data) return null;
  if (options.previewAdmin) {
    return {
      objectKey: data.r2_object_key,
      mimeType: data.mime_type,
      etag: data.etag,
      fileSizeBytes: data.file_size_bytes,
    };
  }
  if (data.upload_status !== "ready" || !data.is_active) return null;
  if (!(await isMangaPublished(supabase, data.manga_id))) return null;
  return {
    objectKey: data.r2_object_key,
    mimeType: data.mime_type,
    etag: data.etag,
    fileSizeBytes: data.file_size_bytes,
  };
}

export async function loadPageObjectForServe(
  pageId: string,
  options: { previewAdmin: boolean },
): Promise<{
  objectKey: string;
  mimeType: string;
  etag: string | null;
  fileSizeBytes: number | null;
} | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("chapter_pages")
    .select(
      "id, chapter_id, r2_object_key, mime_type, etag, file_size_bytes, upload_status",
    )
    .eq("id", pageId)
    .maybeSingle();
  if (error || !data) return null;
  if (options.previewAdmin) {
    return {
      objectKey: data.r2_object_key,
      mimeType: data.mime_type,
      etag: data.etag,
      fileSizeBytes: data.file_size_bytes,
    };
  }
  if (data.upload_status !== "ready") return null;
  if (!(await isChapterPubliclyReadable(supabase, data.chapter_id))) {
    return null;
  }
  return {
    objectKey: data.r2_object_key,
    mimeType: data.mime_type,
    etag: data.etag,
    fileSizeBytes: data.file_size_bytes,
  };
}

export async function openR2ObjectStream(objectKey: string) {
  const adapter = await r2();
  return adapter.getObjectBody(objectKey);
}
