import {
  COVER_ASPECT_RATIO,
  COVER_ASPECT_TOLERANCE,
  MAX_IMAGE_EDGE,
  MAX_IMAGE_PIXELS,
  MEDIA_IMAGE_HEADER_BYTES,
  MEDIA_JPEG_MAX_METADATA_SCAN_BYTES,
  MEDIA_JPEG_SCAN_CHUNK_BYTES,
  type MediaAllowedMimeType,
} from "./media.constants.ts";
import {
  mediaInvalidDimensions,
  mediaMimeMismatch,
  mediaUnsupportedFormat,
  mediaValidation,
  type MediaError,
} from "./media.errors.ts";

export type ImageProbeResult = {
  mime: MediaAllowedMimeType;
  width: number;
  height: number;
};

export type JpegProbeParseResult =
  | { status: "found"; width: number; height: number }
  | { status: "need_more" }
  | { status: "invalid" }
  | { status: "not_jpeg" };

export type ImageRangeReader = (
  start: number,
  endInclusive: number,
) => Promise<Uint8Array | null>;

function readUInt16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function readUInt32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

/** SOF markers that carry frame dimensions (excludes DHT/JPG/DAC). */
function isSofDimensionMarker(marker: number): boolean {
  return (
    marker === 0xc0 || // SOF0
    marker === 0xc1 || // SOF1
    marker === 0xc2 || // SOF2
    marker === 0xc3 || // SOF3
    marker === 0xc5 || // SOF5
    marker === 0xc6 || // SOF6
    marker === 0xc7 || // SOF7
    marker === 0xc9 || // SOF9
    marker === 0xca || // SOF10
    marker === 0xcb || // SOF11
    marker === 0xcd || // SOF13
    marker === 0xce || // SOF14
    marker === 0xcf // SOF15
  );
}

/** Markers with no length field. */
function isStandaloneJpegMarker(marker: number): boolean {
  return (
    marker === 0x01 || // TEM
    (marker >= 0xd0 && marker <= 0xd7) || // RST0–RST7
    marker === 0xd8 || // SOI
    marker === 0xd9 // EOI
  );
}

/**
 * Parse JPEG marker segments from an accumulated header buffer.
 * Does not download entropy-coded scan data beyond SOF when SOF is present.
 */
export function parseJpegDimensions(bytes: Uint8Array): JpegProbeParseResult {
  if (bytes.length < 2) return { status: "need_more" };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return { status: "not_jpeg" };

  let offset = 2;
  while (offset < bytes.length) {
    // Expect a marker start; tolerate repeated 0xFF fill bytes.
    if (bytes[offset] !== 0xff) {
      return { status: "invalid" };
    }
    while (offset < bytes.length && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.length) {
      return { status: "need_more" };
    }

    const marker = bytes[offset]!;
    offset += 1;

    // Escaped 0xFF 0x00 in compressed data shouldn't appear before SOF.
    if (marker === 0x00) {
      return { status: "invalid" };
    }

    if (isStandaloneJpegMarker(marker)) {
      if (marker === 0xd9) {
        return { status: "invalid" };
      }
      continue;
    }

    if (offset + 2 > bytes.length) {
      return { status: "need_more" };
    }

    const segmentLength = readUInt16BE(bytes, offset);
    if (segmentLength < 2) {
      return { status: "invalid" };
    }

    // SOF: length(2) + precision(1) + height(2) + width(2) = 7 bytes minimum payload header.
    if (isSofDimensionMarker(marker)) {
      if (segmentLength < 8) {
        return { status: "invalid" };
      }
      if (offset + 7 > bytes.length) {
        return { status: "need_more" };
      }
      const height = readUInt16BE(bytes, offset + 3);
      const width = readUInt16BE(bytes, offset + 5);
      if (width === 0 || height === 0) {
        return { status: "invalid" };
      }
      return { status: "found", width, height };
    }

    const segmentEnd = offset + segmentLength;
    if (segmentEnd > bytes.length) {
      return { status: "need_more" };
    }
    offset = segmentEnd;
  }

  return { status: "need_more" };
}

function probeJpeg(bytes: Uint8Array): ImageProbeResult | null {
  const parsed = parseJpegDimensions(bytes);
  if (parsed.status !== "found") return null;
  return { mime: "image/jpeg", width: parsed.width, height: parsed.height };
}

function probePng(bytes: Uint8Array): ImageProbeResult | null {
  if (
    bytes.length < 24 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47
  ) {
    return null;
  }
  const width = readUInt32BE(bytes, 16);
  const height = readUInt32BE(bytes, 20);
  return { mime: "image/png", width, height };
}

function probeWebp(bytes: Uint8Array): ImageProbeResult | null {
  if (
    bytes.length < 25 ||
    bytes[0] !== 0x52 ||
    bytes[1] !== 0x49 ||
    bytes[2] !== 0x46 ||
    bytes[3] !== 0x46 ||
    bytes[8] !== 0x57 ||
    bytes[9] !== 0x45 ||
    bytes[10] !== 0x42 ||
    bytes[11] !== 0x50
  ) {
    return null;
  }
  const chunk = String.fromCharCode(
    bytes[12]!,
    bytes[13]!,
    bytes[14]!,
    bytes[15]!,
  );
  if (chunk === "VP8X" && bytes.length >= 30) {
    const width = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16));
    const height = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16));
    return { mime: "image/webp", width, height };
  }
  if (chunk === "VP8 " && bytes.length >= 30) {
    const width = bytes[26]! | (bytes[27]! << 8);
    const height = bytes[28]! | (bytes[29]! << 8);
    return {
      mime: "image/webp",
      width: width & 0x3fff,
      height: height & 0x3fff,
    };
  }
  if (chunk === "VP8L" && bytes.length >= 25) {
    const b0 = bytes[21]!;
    const b1 = bytes[22]!;
    const b2 = bytes[23]!;
    const b3 = bytes[24]!;
    const width = 1 + (((b1 & 0x3f) << 8) | b0);
    const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    return { mime: "image/webp", width, height };
  }
  return null;
}

export function probeImageHeader(bytes: Uint8Array): ImageProbeResult | null {
  return probeJpeg(bytes) ?? probePng(bytes) ?? probeWebp(bytes);
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.byteLength + b.byteLength);
  out.set(a, 0);
  out.set(b, a.byteLength);
  return out;
}

/**
 * Probe image dimensions from an object via bounded ranged reads.
 * PNG/WebP use a single small header read. JPEG grows the buffer in chunks
 * until SOF is found or MEDIA_JPEG_MAX_METADATA_SCAN_BYTES is reached.
 */
export async function probeImageFromRangedObject(input: {
  objectSize: number;
  getRange: ImageRangeReader;
  headerBytes?: number;
  jpegChunkBytes?: number;
  jpegMaxScanBytes?: number;
}): Promise<ImageProbeResult> {
  const headerBytes = input.headerBytes ?? MEDIA_IMAGE_HEADER_BYTES;
  const jpegChunkBytes = input.jpegChunkBytes ?? MEDIA_JPEG_SCAN_CHUNK_BYTES;
  const jpegMaxScanBytes =
    input.jpegMaxScanBytes ?? MEDIA_JPEG_MAX_METADATA_SCAN_BYTES;

  if (input.objectSize <= 0) {
    throw mediaValidation("Uploaded file is empty.");
  }

  const initialEnd = Math.min(headerBytes, input.objectSize) - 1;
  const header = await input.getRange(0, initialEnd);
  if (!header || header.byteLength === 0) {
    throw mediaValidation("Could not read image dimensions.");
  }

  const disallowed = rejectDisallowedSignatures(header);
  if (disallowed) throw disallowed;

  // Fast path: PNG / WebP dimensions fit in the initial header window.
  const pngOrWebp = probePng(header) ?? probeWebp(header);
  if (pngOrWebp) return pngOrWebp;

  const jpegStart = parseJpegDimensions(header);
  if (jpegStart.status === "not_jpeg") {
    throw mediaValidation("Could not read image dimensions.");
  }
  if (jpegStart.status === "found") {
    return {
      mime: "image/jpeg",
      width: jpegStart.width,
      height: jpegStart.height,
    };
  }
  if (jpegStart.status === "invalid") {
    throw mediaValidation("Could not read image dimensions.");
  }

  let buffer = header;
  const scanCap = Math.min(jpegMaxScanBytes, input.objectSize);

  while (buffer.byteLength < scanCap) {
    const nextStart = buffer.byteLength;
    const nextEnd = Math.min(
      nextStart + jpegChunkBytes - 1,
      scanCap - 1,
      input.objectSize - 1,
    );
    if (nextStart > nextEnd) break;

    const chunk = await input.getRange(nextStart, nextEnd);
    if (!chunk || chunk.byteLength === 0) {
      throw mediaValidation("Could not read image dimensions.");
    }
    buffer = concatBytes(buffer, chunk);

    const parsed = parseJpegDimensions(buffer);
    if (parsed.status === "found") {
      return { mime: "image/jpeg", width: parsed.width, height: parsed.height };
    }
    if (parsed.status === "invalid" || parsed.status === "not_jpeg") {
      throw mediaValidation("Could not read image dimensions.");
    }
  }

  throw mediaValidation("Could not read image dimensions.");
}

export function validateProbedImage(input: {
  probed: ImageProbeResult;
  declaredMime: MediaAllowedMimeType;
  requireCoverRatio?: boolean;
}): MediaError | null {
  if (input.probed.mime !== input.declaredMime) {
    return mediaMimeMismatch();
  }
  const { width, height } = input.probed;
  if (width <= 0 || height <= 0) {
    return mediaInvalidDimensions();
  }
  if (width > MAX_IMAGE_EDGE || height > MAX_IMAGE_EDGE) {
    return mediaInvalidDimensions("Image edge exceeds the allowed maximum.");
  }
  if (width * height > MAX_IMAGE_PIXELS) {
    return mediaInvalidDimensions(
      "Image pixel count exceeds the allowed maximum.",
    );
  }
  if (input.requireCoverRatio) {
    const ratio = width / height;
    if (Math.abs(ratio - COVER_ASPECT_RATIO) > COVER_ASPECT_TOLERANCE) {
      return mediaInvalidDimensions(
        "Cover must use a 2:3 presentation ratio after crop.",
      );
    }
  }
  return null;
}

export function rejectDisallowedSignatures(
  bytes: Uint8Array,
): MediaError | null {
  // GIF
  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46
  ) {
    return mediaUnsupportedFormat("GIF is not supported.");
  }
  // SVG / XML / HTML sniff
  const head = new TextDecoder()
    .decode(bytes.slice(0, Math.min(bytes.length, 64)))
    .trimStart()
    .toLowerCase();
  if (
    head.startsWith("<svg") ||
    head.startsWith("<?xml") ||
    head.startsWith("<!doctype html") ||
    head.startsWith("<html")
  ) {
    return mediaUnsupportedFormat();
  }
  return null;
}
