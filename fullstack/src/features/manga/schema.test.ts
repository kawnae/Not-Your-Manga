import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mangaWriteInputSchema,
  slugSchema,
  seriesStatusSchema,
  mangaTypeSchema,
} from "./schema.ts";

describe("slugSchema", () => {
  it("accepts valid slugs", () => {
    assert.equal(slugSchema.parse("the-quiet-blade"), "the-quiet-blade");
    assert.equal(slugSchema.parse("unit04"), "unit04");
  });

  it("rejects invalid slugs", () => {
    assert.throws(() => slugSchema.parse("-leading"));
    assert.throws(() => slugSchema.parse("trailing-"));
    assert.throws(() => slugSchema.parse("Double--Hyphen"));
    assert.throws(() => slugSchema.parse("Has Space"));
    assert.throws(() => slugSchema.parse("UPPER"));
  });
});

describe("manga enums", () => {
  it("accepts supported types and statuses", () => {
    assert.equal(mangaTypeSchema.parse("manhwa"), "manhwa");
    assert.equal(seriesStatusSchema.parse("hiatus"), "hiatus");
  });

  it("rejects unknown values", () => {
    assert.throws(() => mangaTypeSchema.parse("comic"));
    assert.throws(() => seriesStatusSchema.parse("ongoing-ish"));
  });
});

describe("mangaWriteInputSchema", () => {
  it("accepts a valid payload and rejects privileged fields", () => {
    const parsed = mangaWriteInputSchema.parse({
      slug: "sakura-in-the-afternoon",
      title: "Sakura in the Afternoon",
      synopsis: "A quiet romance.",
      author: "Nao Kitagawa",
      mangaType: "manga",
      seriesStatus: "ongoing",
      publicationStatus: "draft",
      genreIds: [1, 2],
    });
    assert.equal(parsed.slug, "sakura-in-the-afternoon");
    assert.throws(() =>
      mangaWriteInputSchema.parse({
        ...parsed,
        createdBy: "00000000-0000-0000-0000-000000000001",
      }),
    );
  });
});
