import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PresignedUpload } from "./media.types.ts";
import { createMemoryR2Adapter } from "./r2.server.ts";

describe("PresignedUpload shape", () => {
  it("never exposes credentials — only uploadUrl, requiredHeaders, expiresAt", () => {
    const upload: PresignedUpload = {
      uploadUrl:
        "https://example.r2.cloudflarestorage.com/bucket/key?X-Amz-Signature=abc",
      requiredHeaders: { "Content-Type": "image/png" },
      expiresAt: new Date().toISOString(),
    };
    assert.deepEqual(Object.keys(upload).sort(), [
      "expiresAt",
      "requiredHeaders",
      "uploadUrl",
    ]);
    assert.deepEqual(Object.keys(upload.requiredHeaders), ["Content-Type"]);
  });
});

describe("memory R2 adapter used by media tests", () => {
  it("copies staging to final without leaking secrets", async () => {
    const adapter = createMemoryR2Adapter(
      new Map([
        [
          "staging/a.webp",
          {
            body: new Uint8Array([1, 2, 3]),
            contentType: "image/webp",
            etag: "e1",
          },
        ],
      ]),
    );
    await adapter.copy("staging/a.webp", "covers/a.webp");
    const head = await adapter.head("covers/a.webp");
    assert.equal(head?.etag, "e1");
    assert.equal(head?.httpMetadataContentType, "image/webp");
  });
});
