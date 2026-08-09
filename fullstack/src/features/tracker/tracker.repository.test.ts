import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mapLocalManga } from "./tracker.mappers.ts";

describe("mapLocalManga", () => {
  it("normalizes pre-migration author fields and missing tracker arrays", () => {
    const row = {
      id: "00000000-0000-4000-8000-000000000001",
      slug: "legacy-title",
      title: "Legacy title",
      alternative_titles: [],
      synopsis: "Synopsis",
      author: "Legacy author",
      artist: "Legacy artist",
      manga_type: "manga",
      series_status: "ongoing",
      release_year: 2020,
      manga_statistics: null,
    } as unknown as Parameters<typeof mapLocalManga>[0];

    const manga = mapLocalManga(row);

    assert.equal(manga.source, "legacy");
    assert.deepEqual(manga.authors, ["Legacy author"]);
    assert.deepEqual(manga.artists, ["Legacy artist"]);
    assert.deepEqual(manga.genres, []);
    assert.equal(manga.coverUrl, null);
    assert.equal(manga.totalChapters, null);
  });
});
