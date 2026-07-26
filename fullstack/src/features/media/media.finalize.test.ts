import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildFinalizeChapterPageRpcArgs,
  buildFinalizeCoverRpcArgs,
  rpcArgsContainChecksum,
} from "./media.finalize-args.ts";
import {
  buildMediaFinalizeFailureLog,
  logMediaFinalizeFailure,
  safeSupabaseErrorCode,
} from "./media.finalize-diagnostics.ts";
import { mediaFinalizationFailed } from "./media.errors.ts";

describe("finalize RPC args omit checksum", () => {
  it("cover finalizer does not send an empty checksum", () => {
    const args = buildFinalizeCoverRpcArgs({
      coverId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      finalObjectKey:
        "covers/dddddddd-dddd-4ddd-8ddd-dddddddddddd/cccccccc-cccc-4ccc-8ccc-cccccccccccc.jpg",
      fileSizeBytes: 2048,
      width: 768,
      height: 1152,
      etag: "etag1",
      activate: true,
    });
    assert.equal(rpcArgsContainChecksum(args), false);
    assert.equal(
      Object.prototype.hasOwnProperty.call(args, "p_checksum_sha256"),
      false,
    );
    assert.deepEqual(Object.keys(args).sort(), [
      "p_activate",
      "p_cover_id",
      "p_etag",
      "p_file_size_bytes",
      "p_final_object_key",
      "p_height",
      "p_width",
    ]);
  });

  it("page finalizer does not send an empty checksum", () => {
    const args = buildFinalizeChapterPageRpcArgs({
      pageId: "55555555-5555-4555-8555-555555555555",
      finalObjectKey:
        "chapters/dddddddd-dddd-4ddd-8ddd-dddddddddddd/ffffffff-ffff-4fff-8fff-ffffffffffff/55555555-5555-4555-8555-555555555555.jpg",
      fileSizeBytes: 1000,
      width: 800,
      height: 1200,
      etag: "pe1",
    });
    assert.equal(rpcArgsContainChecksum(args), false);
    assert.equal(
      Object.prototype.hasOwnProperty.call(args, "p_checksum_sha256"),
      false,
    );
  });
});

describe("media finalize diagnostics", () => {
  it("distinguishes database finalization failure internally", () => {
    const entry = buildMediaFinalizeFailureLog({
      mediaKind: "cover",
      stage: "database_finalization",
      supabaseCode: "23514",
    });
    assert.deepEqual(entry, {
      event: "media_finalize_failed",
      mediaKind: "cover",
      stage: "database_finalization",
      supabaseCode: "23514",
    });
  });

  it("client still receives a safe generic finalization error", () => {
    const error = mediaFinalizationFailed();
    assert.equal(error.code, "FINALIZATION_FAILED");
    assert.equal(error.message, "Could not finalize the upload.");
  });

  it("logs only safe fields — no secrets or object keys", () => {
    const lines: string[] = [];
    const original = console.info;
    console.info = (...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    };
    try {
      logMediaFinalizeFailure({
        mediaKind: "page",
        stage: "r2_promotion",
        supabaseCode: "P0002",
      });
    } finally {
      console.info = original;
    }

    assert.equal(lines.length, 1);
    const payload = JSON.parse(lines[0]!) as Record<string, unknown>;
    assert.deepEqual(Object.keys(payload).sort(), [
      "event",
      "mediaKind",
      "stage",
      "supabaseCode",
    ]);
    const serialized = lines[0]!;
    assert.equal(serialized.includes("staging/"), false);
    assert.equal(serialized.includes("covers/"), false);
    assert.equal(serialized.includes("chapters/"), false);
    assert.equal(serialized.includes("http"), false);
    assert.equal(serialized.includes("secret"), false);
    assert.equal(serialized.includes("AKIA"), false);
    assert.equal(serialized.includes("Bearer"), false);
  });

  it("extracts safe supabase codes only", () => {
    assert.equal(safeSupabaseErrorCode({ code: "23514" }), "23514");
    assert.equal(safeSupabaseErrorCode({ code: "" }), null);
    assert.equal(safeSupabaseErrorCode({ message: "boom" }), null);
    assert.equal(safeSupabaseErrorCode(null), null);
  });
});
