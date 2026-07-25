import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  probeImageHeader,
  rejectDisallowedSignatures,
  validateProbedImage,
} from "./image-metadata.server.ts";

function png1x1(): Uint8Array {
  // Minimal 1x1 PNG
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
  ]);
}

function jpeg3x2(): Uint8Array {
  // SOI + baseline SOF0 (1 component), width=3, height=2
  return Uint8Array.from([
    0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x03, 0x01,
    0x01, 0x11, 0x00,
  ]);
}

/** Minimal WEBP (VP8L) container encoding a 768x1152 (2:3) image. */
function webpCover768x1152(): Uint8Array {
  return Uint8Array.from([
    0x52,
    0x49,
    0x46,
    0x46, // "RIFF"
    0x00,
    0x00,
    0x00,
    0x00, // riff size (unchecked)
    0x57,
    0x45,
    0x42,
    0x50, // "WEBP"
    0x56,
    0x50,
    0x38,
    0x4c, // "VP8L"
    0x00,
    0x00,
    0x00,
    0x00, // chunk size (unchecked)
    0x2f, // VP8L signature byte
    0xff,
    0xc2,
    0x1f,
    0x01, // packed width-1/height-1 bits
  ]);
}

describe("image-metadata", () => {
  it("probes PNG dimensions", () => {
    const probed = probeImageHeader(png1x1());
    assert.deepEqual(probed, { mime: "image/png", width: 1, height: 1 });
  });

  it("probes JPEG dimensions", () => {
    const probed = probeImageHeader(jpeg3x2());
    assert.deepEqual(probed, { mime: "image/jpeg", width: 3, height: 2 });
  });

  it("probes WEBP dimensions", () => {
    const probed = probeImageHeader(webpCover768x1152());
    assert.deepEqual(probed, {
      mime: "image/webp",
      width: 768,
      height: 1152,
    });
  });

  it("rejects GIF signatures", () => {
    const gif = new TextEncoder().encode("GIF89a........");
    const error = rejectDisallowedSignatures(gif);
    assert.ok(error);
    assert.equal(error.code, "UNSUPPORTED_FORMAT");
  });

  it("rejects MIME mismatch", () => {
    const probed = probeImageHeader(png1x1());
    assert.ok(probed);
    const error = validateProbedImage({
      probed,
      declaredMime: "image/jpeg",
    });
    assert.ok(error);
    assert.equal(error.code, "MIME_MISMATCH");
  });

  it("enforces cover 2:3 ratio", () => {
    const error = validateProbedImage({
      probed: { mime: "image/webp", width: 1000, height: 1000 },
      declaredMime: "image/webp",
      requireCoverRatio: true,
    });
    assert.ok(error);
    assert.equal(error.code, "INVALID_DIMENSIONS");

    const ok = validateProbedImage({
      probed: { mime: "image/webp", width: 768, height: 1152 },
      declaredMime: "image/webp",
      requireCoverRatio: true,
    });
    assert.equal(ok, null);
  });

  it("accepts a real probed WEBP cover within the 2:3 ratio", () => {
    const probed = probeImageHeader(webpCover768x1152());
    assert.ok(probed);
    const error = validateProbedImage({
      probed,
      declaredMime: "image/webp",
      requireCoverRatio: true,
    });
    assert.equal(error, null);
  });
});
