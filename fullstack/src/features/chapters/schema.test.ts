import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { chapterNumberSchema, chapterWriteInputSchema } from "./schema.ts";

describe("chapterNumberSchema", () => {
  it("allows zero and decimals", () => {
    assert.equal(chapterNumberSchema.parse(0), 0);
    assert.equal(chapterNumberSchema.parse(12.5), 12.5);
  });

  it("rejects negatives", () => {
    assert.throws(() => chapterNumberSchema.parse(-1));
  });
});

describe("chapterWriteInputSchema", () => {
  it("rejects privileged ownership fields", () => {
    assert.throws(() =>
      chapterWriteInputSchema.parse({
        mangaId: "00000000-0000-0000-0000-000000000001",
        chapterNumber: 1,
        createdBy: "00000000-0000-0000-0000-000000000002",
      }),
    );
  });
});
