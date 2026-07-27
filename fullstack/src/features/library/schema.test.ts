import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ratingUpsertInputSchema,
  ratingValueSchema,
  readingProgressUpsertInputSchema,
  bookmarkToggleInputSchema,
} from "./schema.ts";

describe("ratingValueSchema", () => {
  it("allows 1–5 only", () => {
    assert.equal(ratingValueSchema.parse(5), 5);
    assert.throws(() => ratingValueSchema.parse(0));
    assert.throws(() => ratingValueSchema.parse(6));
  });
});

describe("library input schemas", () => {
  it("rejects privileged user_id fields", () => {
    assert.throws(() =>
      ratingUpsertInputSchema.parse({
        mangaId: "00000000-0000-0000-0000-000000000001",
        rating: 4,
        userId: "00000000-0000-0000-0000-000000000002",
      }),
    );
    assert.throws(() =>
      readingProgressUpsertInputSchema.parse({
        chapterId: "00000000-0000-0000-0000-000000000001",
        lastPageNumber: 1,
        userId: "00000000-0000-0000-0000-000000000002",
      }),
    );
    assert.throws(() =>
      bookmarkToggleInputSchema.parse({
        mangaId: "00000000-0000-0000-0000-000000000001",
        userId: "00000000-0000-0000-0000-000000000002",
      }),
    );
  });
});
