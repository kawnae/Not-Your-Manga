/**
 * Media upload / delivery constants.
 * Covers use a 2:3 presentation ratio (width:height).
 */

export const MEDIA_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type MediaAllowedMimeType = (typeof MEDIA_ALLOWED_MIME_TYPES)[number];

export const COVER_ASPECT_RATIO = 2 / 3;
export const COVER_ASPECT_TOLERANCE = 0.03;

/** Suggested normalized cover output (2:3). Browser crop targets this. */
export const COVER_OUTPUT_WIDTH = 768;
export const COVER_OUTPUT_HEIGHT = 1152;

export const MAX_COVER_BYTES = 8 * 1024 * 1024;
export const MAX_PAGE_BYTES = 12 * 1024 * 1024;
export const MAX_PAGES_PER_BATCH = 80;
export const MAX_BATCH_BYTES = 180 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 40_000_000;
export const MAX_IMAGE_EDGE = 10_000;

/** Presigned PUT lifetime (seconds). */
export const PRESIGNED_UPLOAD_TTL_SECONDS = 5 * 60;

/** Pending intent cleanup eligibility (seconds). */
export const UPLOAD_INTENT_TTL_SECONDS = 24 * 60 * 60;

export const CLIENT_UPLOAD_CONCURRENCY = 4;

export const STAGING_COVER_PREFIX = "staging/covers";
export const STAGING_PAGE_PREFIX = "staging/pages";
export const FINAL_COVER_PREFIX = "covers";
export const FINAL_PAGE_PREFIX = "chapters";

/**
 * Initial ranged read for magic-byte sniffing and PNG/WebP dimensions.
 * PNG IHDR and WebP VP8* headers fit well under this; JPEG only needs SOI here.
 */
export const MEDIA_IMAGE_HEADER_BYTES = 64;

/** Additional JPEG metadata bytes fetched per incremental R2 range. */
export const MEDIA_JPEG_SCAN_CHUNK_BYTES = 16 * 1024;

/**
 * Hard cap on JPEG header/metadata scanning before SOF.
 * Covers large EXIF/ICC APP segments without downloading the full object.
 */
export const MEDIA_JPEG_MAX_METADATA_SCAN_BYTES = 512 * 1024;
