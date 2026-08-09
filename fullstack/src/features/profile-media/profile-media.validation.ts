import {
  PROFILE_MEDIA_LIMITS,
  PROFILE_MEDIA_MIME_TYPES,
  type ProfileMediaKind,
  type ProfileMediaMimeType,
} from "./profile-media.ts";

export type ProfileImageMetadata = {
  mimeType: ProfileMediaMimeType;
  width: number;
  height: number;
};

export class ProfileMediaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProfileMediaValidationError";
  }
}

function uint16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function uint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>>
    0
  );
}

function jpegDimensions(bytes: Uint8Array): ProfileImageMetadata | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let offset = 2;
  const sof = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce,
    0xcf,
  ]);
  while (offset + 3 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset += 1;
    const marker = bytes[offset++]!;
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9 || marker === 0xda || offset + 2 > bytes.length)
      return null;
    const length = uint16(bytes, offset);
    if (length < 2 || offset + length > bytes.length) return null;
    if (sof.has(marker) && length >= 8) {
      return {
        mimeType: "image/jpeg",
        height: uint16(bytes, offset + 3),
        width: uint16(bytes, offset + 5),
      };
    }
    offset += length;
  }
  return null;
}

function pngDimensions(bytes: Uint8Array): ProfileImageMetadata | null {
  if (
    bytes.length < 24 ||
    bytes[0] !== 0x89 ||
    bytes[1] !== 0x50 ||
    bytes[2] !== 0x4e ||
    bytes[3] !== 0x47 ||
    bytes[4] !== 0x0d ||
    bytes[5] !== 0x0a ||
    bytes[6] !== 0x1a ||
    bytes[7] !== 0x0a ||
    String.fromCharCode(...bytes.slice(12, 16)) !== "IHDR"
  )
    return null;
  return {
    mimeType: "image/png",
    width: uint32(bytes, 16),
    height: uint32(bytes, 20),
  };
}

function webpDimensions(bytes: Uint8Array): ProfileImageMetadata | null {
  if (
    bytes.length < 30 ||
    String.fromCharCode(...bytes.slice(0, 4)) !== "RIFF" ||
    String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP"
  )
    return null;
  const chunk = String.fromCharCode(...bytes.slice(12, 16));
  if (chunk === "VP8X") {
    return {
      mimeType: "image/webp",
      width: 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16)),
      height: 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16)),
    };
  }
  if (chunk === "VP8 ") {
    return {
      mimeType: "image/webp",
      width: (bytes[26]! | (bytes[27]! << 8)) & 0x3fff,
      height: (bytes[28]! | (bytes[29]! << 8)) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    const b0 = bytes[21]!;
    const b1 = bytes[22]!;
    const b2 = bytes[23]!;
    const b3 = bytes[24]!;
    return {
      mimeType: "image/webp",
      width: 1 + (((b1 & 0x3f) << 8) | b0),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    };
  }
  return null;
}

export function validateProfileImage(input: {
  bytes: Uint8Array;
  declaredMimeType: string;
  kind: ProfileMediaKind;
}): ProfileImageMetadata {
  const limit = PROFILE_MEDIA_LIMITS[input.kind];
  if (input.bytes.byteLength === 0)
    throw new ProfileMediaValidationError("Choose a non-empty image.");
  if (input.bytes.byteLength > limit.maxBytes)
    throw new ProfileMediaValidationError(
      `${input.kind === "avatar" ? "Avatar" : "Cover"} images must be ${limit.maxBytes / 1024 / 1024} MB or smaller.`,
    );
  if (
    !(PROFILE_MEDIA_MIME_TYPES as readonly string[]).includes(
      input.declaredMimeType,
    )
  )
    throw new ProfileMediaValidationError("Use a JPEG, PNG, or WebP image.");

  const metadata =
    pngDimensions(input.bytes) ??
    webpDimensions(input.bytes) ??
    jpegDimensions(input.bytes);
  if (!metadata || metadata.mimeType !== input.declaredMimeType)
    throw new ProfileMediaValidationError(
      "The file contents do not match a supported image format.",
    );
  if (metadata.width < limit.minWidth || metadata.height < limit.minHeight)
    throw new ProfileMediaValidationError(
      `${input.kind === "avatar" ? "Avatar" : "Cover"} images must be at least ${limit.minWidth} × ${limit.minHeight} pixels.`,
    );
  if (
    metadata.width > 8192 ||
    metadata.height > 8192 ||
    metadata.width * metadata.height > 40_000_000
  )
    throw new ProfileMediaValidationError(
      "That image is too large to process.",
    );
  return metadata;
}
