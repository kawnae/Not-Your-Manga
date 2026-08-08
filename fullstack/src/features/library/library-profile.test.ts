import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PublicLibraryItem } from "@/features/catalogue/public-catalogue.types";

import {
  deriveLibraryHistory,
  deriveLibraryProfileStats,
  historyDayForTimestamp,
  libraryItemStatus,
  libraryProgressLabel,
  parseLibraryTab,
} from "./library-profile.ts";

function makeItem(
  overrides: {
    bookmarkedAt?: string;
    progress?: PublicLibraryItem["progress"];
    manga?: Partial<PublicLibraryItem["manga"]>;
  } = {},
): PublicLibraryItem {
  const { manga: mangaOverrides, ...rest } = overrides;
  return {
    bookmarkedAt: "2026-01-01T00:00:00.000Z",
    progress: null,
    ...rest,
    manga: {
      id: "00000000-0000-0000-0000-000000000001",
      slug: "vagabond",
      title: "Vagabond",
      alternativeTitles: [],
      synopsis: "",
      author: "Inoue",
      mangaType: "manga",
      seriesStatus: "ongoing",
      releaseYear: 1998,
      coverUrl: null,
      genres: [],
      ratingAverage: 0,
      bookmarkCount: 0,
      latestChapter: {
        id: "00000000-0000-0000-0000-0000000000aa",
        chapterNumber: 10,
        title: null,
        volumeNumber: null,
        publishedAt: "2026-01-02T00:00:00.000Z",
      },
      ...mangaOverrides,
    },
  };
}

describe("libraryItemStatus", () => {
  it("maps progress states", () => {
    assert.equal(libraryItemStatus(makeItem()), "plan-to-read");
    assert.equal(
      libraryItemStatus(
        makeItem({
          progress: {
            chapterId: "00000000-0000-0000-0000-0000000000bb",
            chapterNumber: 3,
            lastPageNumber: 2,
            pageOffsetRatio: 0.1,
            completed: false,
            updatedAt: "2026-03-01T12:00:00.000Z",
          },
        }),
      ),
      "reading",
    );
    assert.equal(
      libraryItemStatus(
        makeItem({
          progress: {
            chapterId: "00000000-0000-0000-0000-0000000000bb",
            chapterNumber: 10,
            lastPageNumber: 20,
            pageOffsetRatio: 1,
            completed: true,
            updatedAt: "2026-03-01T12:00:00.000Z",
          },
        }),
      ),
      "completed",
    );
  });
});

describe("deriveLibraryProfileStats", () => {
  it("counts statuses and types from real items", () => {
    const stats = deriveLibraryProfileStats([
      makeItem(),
      makeItem({
        manga: { id: "2", slug: "solo", title: "Solo", mangaType: "manhwa" },
        progress: {
          chapterId: "c1",
          chapterNumber: 1,
          lastPageNumber: 1,
          pageOffsetRatio: 0,
          completed: false,
          updatedAt: "2026-03-02T10:00:00.000Z",
        },
      }),
      makeItem({
        manga: { id: "3", slug: "tales", title: "Tales", mangaType: "manhua" },
        progress: {
          chapterId: "c2",
          chapterNumber: 5,
          lastPageNumber: 8,
          pageOffsetRatio: 1,
          completed: true,
          updatedAt: "2026-03-01T10:00:00.000Z",
        },
      }),
    ]);

    assert.deepEqual(stats.totals, {
      titles: 3,
      reading: 1,
      completed: 1,
      comments: 0,
    });
    assert.equal(stats.statusCounts["plan-to-read"], 1);
    assert.equal(stats.statusCounts["on-hold"], 0);
    assert.equal(stats.statusCounts.dropped, 0);
    assert.equal(stats.typeCounts.manga, 1);
    assert.equal(stats.typeCounts.manhwa, 1);
    assert.equal(stats.typeCounts.manhua, 1);
    assert.equal(stats.lastReadAt, "2026-03-02T10:00:00.000Z");

    const withComments = deriveLibraryProfileStats([makeItem()], 4);
    assert.equal(withComments.totals.comments, 4);
  });
});

describe("historyDayForTimestamp", () => {
  it("groups into Today / Yesterday / Earlier", () => {
    const now = new Date(2026, 2, 10, 15, 0, 0);
    const today = new Date(2026, 2, 10, 8, 0, 0).toISOString();
    const yesterday = new Date(2026, 2, 9, 20, 0, 0).toISOString();
    const earlier = new Date(2026, 2, 1, 20, 0, 0).toISOString();
    assert.equal(historyDayForTimestamp(today, now), "Today");
    assert.equal(historyDayForTimestamp(yesterday, now), "Yesterday");
    assert.equal(historyDayForTimestamp(earlier, now), "Earlier");
  });
});

describe("deriveLibraryHistory", () => {
  it("sorts by most recent progress and skips bookmarks without progress", () => {
    const now = new Date(2026, 2, 10, 15, 0, 0);
    const newerAt = new Date(2026, 2, 10, 12, 0, 0).toISOString();
    const olderAt = new Date(2026, 2, 8, 10, 0, 0).toISOString();
    const history = deriveLibraryHistory(
      [
        makeItem(),
        makeItem({
          manga: { id: "2", slug: "older", title: "Older" },
          progress: {
            chapterId: "c1",
            chapterNumber: 2,
            lastPageNumber: 1,
            pageOffsetRatio: 0,
            completed: false,
            updatedAt: olderAt,
          },
        }),
        makeItem({
          manga: { id: "3", slug: "newer", title: "Newer" },
          progress: {
            chapterId: "c2",
            chapterNumber: 4,
            lastPageNumber: 3,
            pageOffsetRatio: 0.2,
            completed: false,
            updatedAt: newerAt,
          },
        }),
      ],
      now,
    );

    assert.equal(history.length, 2);
    assert.equal(history[0]?.slug, "newer");
    assert.equal(history[0]?.day, "Today");
    assert.equal(history[1]?.slug, "older");
  });
});

describe("libraryProgressLabel", () => {
  it("describes reading state without inventing percentages", () => {
    assert.equal(libraryProgressLabel(makeItem()), "Ch. 10");
    assert.match(
      libraryProgressLabel(
        makeItem({
          progress: {
            chapterId: "c1",
            chapterNumber: 3,
            lastPageNumber: 2,
            pageOffsetRatio: 0,
            completed: false,
            updatedAt: "2026-03-01T00:00:00.000Z",
          },
        }),
      ),
      /^Reading · Ch\. 3 · p\. 2$/,
    );
  });
});

describe("parseLibraryTab", () => {
  it("defaults to list and only keeps library content tabs", () => {
    assert.equal(parseLibraryTab(undefined), "list");
    assert.equal(parseLibraryTab("summary"), "summary");
    assert.equal(parseLibraryTab("comments"), "comments");
    assert.equal(parseLibraryTab("edit-profile"), "list");
    assert.equal(parseLibraryTab("security"), "list");
    assert.equal(parseLibraryTab("nope"), "list");
  });
});
