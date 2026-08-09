import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createProviderMangaSlug } from "./provider-slug.ts";

describe("createProviderMangaSlug", () => {
  it("includes provider identity so equal titles cannot collide", () => {
    assert.equal(
      createProviderMangaSlug("fixture", "42", "Same Title"),
      "fixture-4-3432-same-title",
    );
    assert.notEqual(
      createProviderMangaSlug("fixture", "43", "Same Title"),
      "fixture-4-3432-same-title",
    );
  });
});
