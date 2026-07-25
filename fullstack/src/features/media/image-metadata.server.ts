import {
  COVER_ASPECT_RATIO,
  COVER_ASPECT_TOLERANCE,
  MAX_IMAGE_EDGE,
  MAX_IMAGE_PIXELS,
  type MediaAllowedMimeType,
} from "./media.constants.ts";
import {
  mediaInvalidDimensions,
  mediaMimeMismatch,
  mediaUnsupportedFormat,
  type MediaError,
} from "./media.errors.ts";

export type ImageProbeResult = {
  mime: MediaAllowedMimeType;
  width: number;
  height: number;
};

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

function probeJpeg(bytes: Uint8Array): ImageProbeResult | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1]!;
    const size = readUInt16BE(bytes, offset + 2);
    if (size < 2) return null;
    // SOF0 / SOF2
    if (marker === 0xc0 || marker === 0xc2) {
      const height = readUInt16BE(bytes, offset + 5);
      const width = readUInt16BE(bytes, offset + 7);
      return { mime: "image/jpeg", width, height };
    }
    offset += 2 + size;
  }
  return null;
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
