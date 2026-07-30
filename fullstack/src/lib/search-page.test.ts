import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildSearchPageParams,
  countActiveSearchFilters,
  parseSearchPageSearch,
} from "./search-page.ts";

describe("search page params", () => {
  it("normalises query, genres, status, sort, and page", () => {
    assert.deepEqual(
      parseSearchPageSearch({
        q: "  alma  ",
        genres: "action,romance",
        status: "ongoing",
        sort: "title_asc",
        page: "2",
      }),
      {
        q: "alma",
        genres: ["action", "romance"],
        status: "ongoing",
        sort: "title_asc",
        page: 2,
      },
    );
  });

  it("falls back safely for invalid values", () => {
    const parsed = parseSearchPageSearch({
      q: 12,
      genres: null,
      status: "nope",
      sort: "rating",
      page: 0,
    });
    assert.equal(parsed.q, "");
    assert.deepEqual(parsed.genres, []);
    assert.equal(parsed.status, undefined);
    assert.equal(parsed.sort, "updated_at");
    assert.equal(parsed.page, 1);
  });

  it("builds advanced-search params from a live query", () => {
    assert.deepEqual(buildSearchPageParams(" alma "), {
      q: "alma",
      genres: [],
      status: undefined,
      sort: "relevance",
      page: 1,
    });
    assert.equal(buildSearchPageParams("").sort, "updated_at");
  });

  it("counts active filters", () => {
    assert.equal(
      countActiveSearchFilters({
        q: "a",
        genres: ["action"],
        status: "ongoing",
        sort: "relevance",
        page: 1,
      }),
      2,
    );
  });
});
