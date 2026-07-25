import { randomUUID } from "node:crypto";

import {
  FINAL_COVER_PREFIX,
  FINAL_PAGE_PREFIX,
  MEDIA_ALLOWED_MIME_TYPES,
  STAGING_COVER_PREFIX,
  STAGING_PAGE_PREFIX,
  type MediaAllowedMimeType,
} from "./media.constants.ts";
import { mediaValidation, type MediaError } from "./media.errors.ts";

const MIME_TO_EXT: Record<MediaAllowedMimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function extensionForMime(mime: MediaAllowedMimeType): string {
  return MIME_TO_EXT[mime];
}

export function normalizeMime(value: string): MediaAllowedMimeType | null {
  const mime = value.toLowerCase().trim() as MediaAllowedMimeType;
  return (MEDIA_ALLOWED_MIME_TYPES as readonly string[]).includes(mime)
    ? mime
    : null;
}

function assertSafeId(id: string, label: string): MediaError | null {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id,
    )
  ) {
    return mediaValidation(`Invalid ${label}.`, label);
  }
  return null;
}

function assertSafeKey(key: string): MediaError | null {
  if (!key || key.includes("..") || key.includes("\\") || key.startsWith("/")) {
    return mediaValidation("Invalid object key.");
  }
  if (key.includes("://")) {
    return mediaValidation("Invalid object key.");
  }
  return null;
}

export function buildStagingCoverKey(input: {
  mangaId: string;
  uploadId: string;
  mime: MediaAllowedMimeType;
}): { key: string } | { error: MediaError } {
  const mangaErr = assertSafeId(input.mangaId, "mangaId");
  if (mangaErr) return { error: mangaErr };
  const uploadErr = assertSafeId(input.uploadId, "uploadId");
  if (uploadErr) return { error: uploadErr };
  const key = `${STAGING_COVER_PREFIX}/${input.mangaId}/${input.uploadId}.${extensionForMime(input.mime)}`;
  const keyErr = assertSafeKey(key);
  if (keyErr) return { error: keyErr };
  return { key };
}

export function buildFinalCoverKey(input: {
  mangaId: string;
  coverId: string;
  mime: MediaAllowedMimeType;
}): { key: string } | { error: MediaError } {
  const mangaErr = assertSafeId(input.mangaId, "mangaId");
  if (mangaErr) return { error: mangaErr };
  const coverErr = assertSafeId(input.coverId, "coverId");
  if (coverErr) return { error: coverErr };
  const key = `${FINAL_COVER_PREFIX}/${input.mangaId}/${input.coverId}.${extensionForMime(input.mime)}`;
  const keyErr = assertSafeKey(key);
  if (keyErr) return { error: keyErr };
  return { key };
}

export function buildStagingPageKey(input: {
  chapterId: string;
  uploadId: string;
  mime: MediaAllowedMimeType;
}): { key: string } | { error: MediaError } {
  const chapterErr = assertSafeId(input.chapterId, "chapterId");
  if (chapterErr) return { error: chapterErr };
  const uploadErr = assertSafeId(input.uploadId, "uploadId");
  if (uploadErr) return { error: uploadErr };
  const key = `${STAGING_PAGE_PREFIX}/${input.chapterId}/${input.uploadId}.${extensionForMime(input.mime)}`;
  const keyErr = assertSafeKey(key);
  if (keyErr) return { error: keyErr };
  return { key };
}

export function buildFinalPageKey(input: {
  mangaId: string;
  chapterId: string;
  pageId: string;
  mime: MediaAllowedMimeType;
}): { key: string } | { error: MediaError } {
  const mangaErr = assertSafeId(input.mangaId, "mangaId");
  if (mangaErr) return { error: mangaErr };
  const chapterErr = assertSafeId(input.chapterId, "chapterId");
  if (chapterErr) return { error: chapterErr };
  const pageErr = assertSafeId(input.pageId, "pageId");
  if (pageErr) return { error: pageErr };
  const key = `${FINAL_PAGE_PREFIX}/${input.mangaId}/${input.chapterId}/${input.pageId}.${extensionForMime(input.mime)}`;
  const keyErr = assertSafeKey(key);
  if (keyErr) return { error: keyErr };
  return { key };
}

export function newUploadId(): string {
  return randomUUID();
}

export function publicCoverUrl(coverId: string): string {
  return `/media/covers/${coverId}`;
}

export function publicPageUrl(pageId: string): string {
  return `/media/pages/${pageId}`;
}

export function adminCoverPreviewUrl(coverId: string): string {
  return `/media/covers/${coverId}?preview=1`;
}

export function adminPagePreviewUrl(pageId: string): string {
  return `/media/pages/${pageId}?preview=1`;
}
