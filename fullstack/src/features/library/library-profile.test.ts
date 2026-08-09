import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LibraryEntry } from "@/features/tracker/tracker.types";
import {
  deriveLibraryHistory,
  deriveLibraryProfileStats,
  libraryItemStatus,
  libraryProgressLabel,
  parseLibraryTab,
} from "./library-profile.ts";

function makeEntry(overrides: Partial<LibraryEntry> = {}): LibraryEntry {
  return {
    status: "plan_to_read",
    progressChapters: 0,
    progressVolumes: 0,
    startedAt: null,
    completedAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    manga: {
      id: "00000000-0000-4000-8000-000000000001",
      source: "legacy",
      externalId: null,
      sourceUrl: null,
      slug: "vagabond",
      title: "Vagabond",
      alternativeTitles: [],
      synopsis: "",
      authors: ["Inoue"],
      artists: [],
      mangaType: "manga",
      seriesStatus: "ongoing",
      releaseYear: 1998,
      coverUrl: null,
      genres: [],
      totalChapters: null,
      totalVolumes: null,
      metadataSyncedAt: null,
      ratingAverage: 0,
      ratingCount: 0,
      trackedCount: 0,
      commentCount: 0,
    },
    ...overrides,
  };
}

describe("tracker-backed library profile", () => {
  it("maps persisted statuses and produces page-free progress labels", () => {
    assert.equal(
      libraryItemStatus(makeEntry({ status: "on_hold" })),
      "on-hold",
    );
    assert.equal(
      libraryItemStatus(makeEntry({ status: "plan_to_read" })),
      "plan-to-read",
    );
    assert.equal(
      libraryProgressLabel(
        makeEntry({ status: "reading", progressChapters: 34 }),
      ),
      "Reading · Ch. 34",
    );
    assert.equal(
      libraryProgressLabel(
        makeEntry({ status: "completed", progressChapters: 120 }),
      ),
      "Completed · 120 chapters",
    );
  });

  it("counts all five real tracker states", () => {
    const entries = [
      "reading",
      "completed",
      "on_hold",
      "plan_to_read",
      "dropped",
    ].map((status, index) =>
      makeEntry({
        status: status as LibraryEntry["status"],
        manga: {
          ...makeEntry().manga,
          id: String(index),
          mangaType: index === 1 ? "manhwa" : "manga",
        },
      }),
    );
    const stats = deriveLibraryProfileStats(entries, 3);
    assert.equal(stats.totals.titles, 5);
    assert.equal(stats.statusCounts.reading, 1);
    assert.equal(stats.statusCounts["on-hold"], 1);
    assert.equal(stats.statusCounts.dropped, 1);
    assert.equal(stats.totals.comments, 3);
  });

  it("uses tracker updates as history rather than page reads", () => {
    const history = deriveLibraryHistory([
      makeEntry({ updatedAt: "2026-03-01T00:00:00.000Z" }),
      makeEntry({
        updatedAt: "2026-03-02T00:00:00.000Z",
        status: "reading",
        progressChapters: 4,
        manga: { ...makeEntry().manga, id: "2", slug: "newer" },
      }),
    ]);
    assert.equal(history[0]?.slug, "newer");
    assert.equal(history[0]?.chapterLabel, "Reading · Ch. 4");
  });

  it("keeps only current library content tabs", () => {
    assert.equal(parseLibraryTab(undefined), "list");
    assert.equal(parseLibraryTab("summary"), "summary");
    assert.equal(parseLibraryTab("security"), "list");
  });
});
