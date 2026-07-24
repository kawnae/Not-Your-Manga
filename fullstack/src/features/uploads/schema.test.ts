import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mangaCoverWriteInputSchema,
  r2ObjectKeySchema,
  uploadStatusSchema,
} from "./schema.ts";

describe("upload schemas", () => {
  it("accepts object keys and rejects URLs", () => {
    assert.equal(
      r2ObjectKeySchema.parse("covers/manga/abc.jpg"),
      "covers/manga/abc.jpg",
    );
    assert.throws(() =>
      r2ObjectKeySchema.parse("https://cdn.example/covers/abc.jpg"),
    );
  });

  it("validates upload status and rejects uploader IDs", () => {
    assert.equal(uploadStatusSchema.parse("ready"), "ready");
    assert.throws(() =>
      mangaCoverWriteInputSchema.parse({
        mangaId: "00000000-0000-0000-0000-000000000001",
        r2ObjectKey: "covers/a.jpg",
        fileName: "a.jpg",
        mimeType: "image/jpeg",
        fileSizeBytes: 100,
        width: 100,
        height: 150,
        uploadStatus: "ready",
        uploadedBy: "00000000-0000-0000-0000-000000000002",
      }),
    );
  });
});
