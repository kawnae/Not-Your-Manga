import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  parseRecentMangaSearches,
  removeRecentMangaSearch,
  serializeRecentMangaSearches,
  upsertRecentMangaSearch,
} from "./recent-manga-searches.ts";

const alma = {
  id: "1",
  slug: "alma",
  title: "Alma",
  coverUrl: "/media/covers/1",
  author: "A. Writer",
  latestChapterLabel: "Ch. 12",
};

const beta = {
  id: "2",
  slug: "beta",
  title: "Beta",
  coverUrl: null,
  author: "B. Author",
  latestChapterLabel: null,
};

const gamma = {
  id: "3",
  slug: "gamma",
  title: "Gamma",
  coverUrl: "/media/covers/3",
  author: "C. Creator",
  latestChapterLabel: "Ch. 1",
};

describe("recent manga searches", () => {
  it("parses valid history and ignores corrupt entries", () => {
    const raw = JSON.stringify([
      { ...alma, selectedAt: 30 },
      { id: "bad" },
      { ...beta, selectedAt: 10 },
      { ...alma, selectedAt: 5 },
    ]);

    assert.deepEqual(parseRecentMangaSearches(raw), [
      { ...alma, selectedAt: 30 },
      { ...beta, selectedAt: 10 },
    ]);
    assert.deepEqual(parseRecentMangaSearches("not-json"), []);
    assert.deepEqual(parseRecentMangaSearches(null), []);
  });

  it("moves a re-selected manga to the front and caps at 6", () => {
    let items = upsertRecentMangaSearch([], alma, 1);
    items = upsertRecentMangaSearch(items, beta, 2);
    items = upsertRecentMangaSearch(items, gamma, 3);
    items = upsertRecentMangaSearch(items, beta, 4);

    assert.deepEqual(
      items.map((item) => item.id),
      ["2", "3", "1"],
    );
    assert.equal(items[0]?.selectedAt, 4);

    for (let index = 4; index <= 10; index += 1) {
      items = upsertRecentMangaSearch(
        items,
        {
          id: String(index),
          slug: `m-${index}`,
          title: `Manga ${index}`,
          coverUrl: null,
          author: "Author",
          latestChapterLabel: null,
        },
        index,
      );
    }

    assert.equal(items.length, 6);
    assert.equal(items[0]?.id, "10");
  });

  it("removes a single entry and round-trips serialization", () => {
    const items = upsertRecentMangaSearch(
      upsertRecentMangaSearch([], alma, 1),
      beta,
      2,
    );
    const next = removeRecentMangaSearch(items, alma.id);
    assert.deepEqual(
      next.map((item) => item.id),
      ["2"],
    );

    const encoded = serializeRecentMangaSearches(items);
    assert.deepEqual(parseRecentMangaSearches(encoded), items);
  });
});
