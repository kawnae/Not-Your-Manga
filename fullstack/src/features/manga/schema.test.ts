import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { slugSchema, seriesStatusSchema, mangaTypeSchema } from "./schema.ts";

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
