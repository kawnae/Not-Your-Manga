import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  MEDIA_IMAGE_HEADER_BYTES,
  MEDIA_JPEG_MAX_METADATA_SCAN_BYTES,
  MEDIA_JPEG_SCAN_CHUNK_BYTES,
} from "./media.constants.ts";
import {
  parseJpegDimensions,
  probeImageFromRangedObject,
  probeImageHeader,
  rejectDisallowedSignatures,
  validateProbedImage,
} from "./image-metadata.server.ts";
import { createMemoryR2Adapter, type R2Adapter } from "./r2.server.ts";

function png1x1(): Uint8Array {
  // Minimal 1x1 PNG
  return Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53, 0xde,
  ]);
}

function sofSegment(marker: number, width: number, height: number): Uint8Array {
  // length=11: precision + height + width + 1 component
  return Uint8Array.from([
    0xff,
    marker,
    0x00,
    0x0b,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
  ]);
}

function appSegment(marker: number, payloadSize: number): Uint8Array {
  const length = payloadSize + 2;
  const out = new Uint8Array(2 + length);
  out[0] = 0xff;
  out[1] = marker;
  out[2] = (length >> 8) & 0xff;
  out[3] = length & 0xff;
  // payload left as zeros
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }
  return out;
}

function jpegWithSof(
  sofMarker: number,
  width: number,
  height: number,
  prefixSegments: Uint8Array[] = [],
): Uint8Array {
  return concat(
    Uint8Array.from([0xff, 0xd8]),
    ...prefixSegments,
    sofSegment(sofMarker, width, height),
  );
}

function jpeg3x2(): Uint8Array {
  return jpegWithSof(0xc0, 3, 2);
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

function trackingAdapter(body: Uint8Array, contentType: string) {
  const memory = createMemoryR2Adapter(
    new Map([
      [
        "staging/probe.bin",
        {
          body,
          contentType,
          etag: "etag-1",
        },
      ],
    ]),
  );
  const ranges: Array<{ start: number; endInclusive: number }> = [];
  const adapter: R2Adapter & {
    ranges: typeof ranges;
    maxEndInclusive: () => number;
  } = {
    ...memory,
    ranges,
    maxEndInclusive() {
      return ranges.reduce((max, r) => Math.max(max, r.endInclusive), -1);
    },
    async getRange(key, start, endInclusive) {
      ranges.push({ start, endInclusive });
      return memory.getRange(key, start, endInclusive);
    },
  };
  return adapter;
}

describe("image-metadata", () => {
  it("probes PNG dimensions", () => {
    const probed = probeImageHeader(png1x1());
    assert.deepEqual(probed, { mime: "image/png", width: 1, height: 1 });
  });

  it("probes baseline JPEG with SOF inside the initial range", () => {
    const probed = probeImageHeader(jpeg3x2());
    assert.deepEqual(probed, { mime: "image/jpeg", width: 3, height: 2 });
  });

  it("probes progressive JPEG (SOF2)", () => {
    const probed = probeImageHeader(jpegWithSof(0xc2, 40, 60));
    assert.deepEqual(probed, { mime: "image/jpeg", width: 40, height: 60 });
  });

  it("probes JPEG with SOF after more than 96 bytes", () => {
    // 100-byte APP0 payload → segment is 104 bytes; SOF starts after SOI+APP.
    const jpeg = jpegWithSof(0xc0, 12, 18, [appSegment(0xe0, 100)]);
    assert.ok(jpeg.byteLength > 96);
    const probed = probeImageHeader(jpeg);
    assert.deepEqual(probed, { mime: "image/jpeg", width: 12, height: 18 });
  });

  it("probes JPEG with a large EXIF APP1 segment", () => {
    const jpeg = jpegWithSof(0xc0, 100, 150, [appSegment(0xe1, 8_000)]);
    const probed = probeImageHeader(jpeg);
    assert.deepEqual(probed, { mime: "image/jpeg", width: 100, height: 150 });
  });

  it("probes JPEG with an ICC APP2 segment", () => {
    const jpeg = jpegWithSof(0xc0, 80, 120, [appSegment(0xe2, 4_000)]);
    const probed = probeImageHeader(jpeg);
    assert.deepEqual(probed, { mime: "image/jpeg", width: 80, height: 120 });
  });

  it("probes JPEG with repeated marker fill bytes", () => {
    const fill = Uint8Array.from([0xff, 0xff, 0xff]);
    const jpeg = concat(
      Uint8Array.from([0xff, 0xd8]),
      fill,
      sofSegment(0xc0, 7, 9),
    );
    const probed = probeImageHeader(jpeg);
    assert.deepEqual(probed, { mime: "image/jpeg", width: 7, height: 9 });
  });

  it("rejects truncated JPEG", () => {
    const truncated = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    assert.equal(parseJpegDimensions(truncated).status, "need_more");
    assert.equal(probeImageHeader(truncated), null);
  });

  it("rejects malformed JPEG segment length", () => {
    const bad = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01]);
    assert.equal(parseJpegDimensions(bad).status, "invalid");
    assert.equal(probeImageHeader(bad), null);
  });

  it("does not treat DHT / JPG / DAC as SOF dimension markers", () => {
    for (const marker of [0xc4, 0xc8, 0xcc]) {
      // length=8 so segment is skippable; no real SOF follows → need_more / null
      const jpeg = concat(
        Uint8Array.from([0xff, 0xd8]),
        Uint8Array.from([0xff, marker, 0x00, 0x08, 0, 0, 0, 0, 0, 0]),
      );
      assert.equal(parseJpegDimensions(jpeg).status, "need_more");
      assert.equal(probeImageHeader(jpeg), null);
    }
  });

  it("supports all required SOF dimension markers", () => {
    const markers = [
      0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce,
      0xcf,
    ];
    for (const marker of markers) {
      const probed = probeImageHeader(jpegWithSof(marker, 11, 22));
      assert.deepEqual(probed, { mime: "image/jpeg", width: 11, height: 22 });
    }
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

describe("probeImageFromRangedObject", () => {
  it("probes PNG with a single small header range", async () => {
    const body = png1x1();
    const adapter = trackingAdapter(body, "image/png");
    const probed = await probeImageFromRangedObject({
      objectSize: body.byteLength,
      getRange: (start, end) =>
        adapter.getRange("staging/probe.bin", start, end),
    });
    assert.deepEqual(probed, { mime: "image/png", width: 1, height: 1 });
    assert.equal(adapter.ranges.length, 1);
    assert.ok(adapter.ranges[0]!.endInclusive < MEDIA_IMAGE_HEADER_BYTES);
  });

  it("probes WebP with a single small header range", async () => {
    const body = webpCover768x1152();
    const adapter = trackingAdapter(body, "image/webp");
    const probed = await probeImageFromRangedObject({
      objectSize: body.byteLength,
      getRange: (start, end) =>
        adapter.getRange("staging/probe.bin", start, end),
    });
    assert.deepEqual(probed, {
      mime: "image/webp",
      width: 768,
      height: 1152,
    });
    assert.equal(adapter.ranges.length, 1);
  });

  it("performs additional ranged reads for JPEG with late SOF", async () => {
    const jpeg = jpegWithSof(0xc0, 32, 48, [appSegment(0xe1, 2_000)]);
    assert.ok(jpeg.byteLength > MEDIA_IMAGE_HEADER_BYTES);
    const adapter = trackingAdapter(jpeg, "image/jpeg");
    const probed = await probeImageFromRangedObject({
      objectSize: jpeg.byteLength,
      getRange: (start, end) =>
        adapter.getRange("staging/probe.bin", start, end),
      headerBytes: MEDIA_IMAGE_HEADER_BYTES,
      jpegChunkBytes: MEDIA_JPEG_SCAN_CHUNK_BYTES,
    });
    assert.deepEqual(probed, { mime: "image/jpeg", width: 32, height: 48 });
    assert.ok(adapter.ranges.length >= 2);
    assert.ok(adapter.maxEndInclusive() < MEDIA_JPEG_MAX_METADATA_SCAN_BYTES);
  });

  it("never requests more than the configured maximum JPEG scan bytes", async () => {
    const maxScan = 256;
    // APP payload large enough that SOF sits beyond maxScan.
    const jpeg = jpegWithSof(0xc0, 10, 20, [appSegment(0xe1, 400)]);
    const adapter = trackingAdapter(jpeg, "image/jpeg");
    await assert.rejects(
      () =>
        probeImageFromRangedObject({
          objectSize: jpeg.byteLength,
          getRange: (start, end) =>
            adapter.getRange("staging/probe.bin", start, end),
          headerBytes: 32,
          jpegChunkBytes: 64,
          jpegMaxScanBytes: maxScan,
        }),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        (error as { message: string }).message ===
          "Could not read image dimensions.",
    );
    assert.ok(adapter.ranges.length >= 1);
    assert.ok(adapter.maxEndInclusive() < maxScan);
    for (const range of adapter.ranges) {
      assert.ok(range.endInclusive < maxScan);
      assert.ok(range.endInclusive < jpeg.byteLength);
    }
  });

  it("fails when SOF exceeds the maximum metadata scan limit", async () => {
    const jpeg = jpegWithSof(0xc0, 5, 6, [
      appSegment(0xe1, MEDIA_JPEG_MAX_METADATA_SCAN_BYTES),
    ]);
    const adapter = trackingAdapter(jpeg, "image/jpeg");
    await assert.rejects(
      () =>
        probeImageFromRangedObject({
          objectSize: jpeg.byteLength,
          getRange: (start, end) =>
            adapter.getRange("staging/probe.bin", start, end),
        }),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        (error as { message: string }).message ===
          "Could not read image dimensions.",
    );
    assert.ok(adapter.maxEndInclusive() < MEDIA_JPEG_MAX_METADATA_SCAN_BYTES);
  });

  it("mirrors verifyAndProbe JPEG path: extra ranges, never above scan cap", async () => {
    // verifyAndProbe delegates to probeImageFromRangedObject with the R2 adapter.
    const jpeg = jpegWithSof(0xc0, 64, 96, [appSegment(0xe1, 1_500)]);
    const adapter = trackingAdapter(jpeg, "image/jpeg");
    const probed = await probeImageFromRangedObject({
      objectSize: jpeg.byteLength,
      getRange: (start, end) =>
        adapter.getRange("staging/probe.bin", start, end),
    });
    assert.deepEqual(probed, { mime: "image/jpeg", width: 64, height: 96 });
    assert.ok(adapter.ranges.length >= 2);
    assert.ok(adapter.maxEndInclusive() < MEDIA_JPEG_MAX_METADATA_SCAN_BYTES);
    for (const range of adapter.ranges) {
      assert.ok(range.endInclusive < MEDIA_JPEG_MAX_METADATA_SCAN_BYTES);
    }
  });
});
