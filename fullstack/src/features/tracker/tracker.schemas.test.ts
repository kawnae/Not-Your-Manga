import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { libraryEntryUpsertSchema } from "./tracker.schemas.ts";

describe("tracker schemas", () => {
  it("persists all five list statuses", () => {
    for (const status of [
      "reading",
      "completed",
      "on_hold",
      "plan_to_read",
      "dropped",
    ]) {
      assert.equal(
        libraryEntryUpsertSchema.safeParse({
          mangaId: "00000000-0000-4000-8000-000000000001",
          status,
          progressChapters: 12.5,
          progressVolumes: 2,
        }).success,
        true,
      );
    }
  });

  it("does not accept browser supplied ownership", () => {
    assert.equal(
      libraryEntryUpsertSchema.safeParse({
        mangaId: "00000000-0000-4000-8000-000000000001",
        status: "reading",
        progressChapters: 1,
        progressVolumes: 0,
        userId: "00000000-0000-4000-8000-000000000002",
      }).success,
      false,
    );
  });
});
