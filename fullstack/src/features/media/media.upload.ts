import {
  CLIENT_UPLOAD_CONCURRENCY,
  MEDIA_ALLOWED_MIME_TYPES,
  type MediaAllowedMimeType,
} from "./media.constants.ts";
import type { PresignedUpload } from "./media.types.ts";

const EXT_TO_MIME: Record<string, MediaAllowedMimeType> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export function resolveFileMime(file: File): MediaAllowedMimeType | null {
  const declared = file.type.toLowerCase().trim();
  if ((MEDIA_ALLOWED_MIME_TYPES as readonly string[]).includes(declared)) {
    return declared as MediaAllowedMimeType;
  }
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXT_TO_MIME[ext] ?? null;
}

export function naturalCompareFileName(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function putFileToPresignedUrl(
  file: File,
  upload: PresignedUpload,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(upload.uploadUrl, {
    method: "PUT",
    headers: upload.requiredHeaders,
    body: file,
    signal,
  });
  if (!response.ok) {
    throw new Error(`Upload failed (${response.status}).`);
  }
}

export type ConcurrentUploadItem = {
  file: File;
  upload: PresignedUpload;
};

export async function runConcurrentUploads(
  items: ConcurrentUploadItem[],
  options: {
    concurrency?: number;
    signal?: AbortSignal;
    onProgress?: (completed: number, total: number) => void;
    onItemError?: (index: number, error: Error) => void;
  } = {},
): Promise<number[]> {
  const concurrency = options.concurrency ?? CLIENT_UPLOAD_CONCURRENCY;
  const failedIndices: number[] = [];
  let completed = 0;
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      if (options.signal?.aborted) return;
      const index = nextIndex;
      nextIndex += 1;
      const item = items[index];
      if (!item) continue;
      try {
        await putFileToPresignedUrl(item.file, item.upload, options.signal);
      } catch (error) {
        failedIndices.push(index);
        options.onItemError?.(
          index,
          error instanceof Error ? error : new Error("Upload failed."),
        );
      } finally {
        completed += 1;
        options.onProgress?.(completed, items.length);
      }
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker(),
  );
  await Promise.all(workers);
  return failedIndices;
}

export function newClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
