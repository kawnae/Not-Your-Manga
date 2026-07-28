import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildCoverUrl,
  buildPageUrl,
  clampPageNumber,
  findAdjacentChapterIds,
  formatPublicChapterLabel,
  isChapterComplete,
} from "./public-catalogue.mappers.ts";
import {
  getPublishedChapterInputSchema,
  listPublicMangaInputSchema,
  mangaSlugInputSchema,
  relatedMangaInputSchema,
} from "./public-catalogue.schemas.ts";
import {
  keysInvalidatedByBookmarkToggle,
  keysInvalidatedByReadingProgress,
  publicCatalogueQueryKeys,
} from "./public-catalogue.query-keys.ts";

describe("public catalogue mappers", () => {
  it("builds media route paths, never r2 keys", () => {
    assert.equal(
      buildCoverUrl("00000000-0000-0000-0000-000000000001"),
      "/media/covers/00000000-0000-0000-0000-000000000001",
    );
    assert.equal(buildCoverUrl(null), null);
    assert.equal(buildCoverUrl(undefined), null);
    assert.equal(
      buildPageUrl("00000000-0000-0000-0000-000000000002"),
      "/media/pages/00000000-0000-0000-0000-000000000002",
    );
  });

  it("formats chapter labels with and without a title", () => {
    assert.equal(
      formatPublicChapterLabel(12, "The road to Hakone"),
      "Ch. 12 — The road to Hakone",
    );
    assert.equal(formatPublicChapterLabel(12, null), "Ch. 12");
  });

  it("finds adjacent chapter ids by position", () => {
    const ordered = ["a", "b", "c"];
    assert.deepEqual(findAdjacentChapterIds(ordered, "b"), {
      previousChapterId: "a",
      nextChapterId: "c",
    });
    assert.deepEqual(findAdjacentChapterIds(ordered, "a"), {
      previousChapterId: null,
      nextChapterId: "b",
    });
    assert.deepEqual(findAdjacentChapterIds(ordered, "c"), {
      previousChapterId: "b",
      nextChapterId: null,
    });
    assert.deepEqual(findAdjacentChapterIds(ordered, "missing"), {
      previousChapterId: null,
      nextChapterId: null,
    });
  });

  it("clamps requested page numbers against the live ready page count", () => {
    assert.equal(clampPageNumber(5, 10), 5);
    assert.equal(clampPageNumber(50, 10), 10);
    assert.equal(clampPageNumber(0, 10), 1);
    assert.equal(clampPageNumber(-3, 10), 1);
    assert.equal(clampPageNumber(5, 0), 5);
  });

  it("only considers a chapter complete once every ready page is reached", () => {
    assert.equal(isChapterComplete(10, 10), true);
    assert.equal(isChapterComplete(9, 10), false);
    assert.equal(isChapterComplete(1, 0), false);
  });
});

describe("public catalogue schemas", () => {
  it("defaults list filters and enforces pagination limits", () => {
    const parsed = listPublicMangaInputSchema.parse({});
    assert.equal(parsed.search, "");
    assert.equal(parsed.genreSlug, undefined);
    assert.equal(parsed.sort, "updated_at");
    assert.equal(parsed.page, 1);
    assert.equal(parsed.pageSize, 24);

    assert.equal(
      listPublicMangaInputSchema.safeParse({ pageSize: 200 }).success,
      false,
    );
    assert.equal(
      listPublicMangaInputSchema.safeParse({ userId: "x" }).success,
      false,
    );
  });

  it("requires a valid slug format", () => {
    assert.equal(
      mangaSlugInputSchema.safeParse({ slug: "Sakura In" }).success,
      false,
    );
    assert.equal(
      mangaSlugInputSchema.safeParse({ slug: "sakura-in-the-afternoon" })
        .success,
      true,
    );
  });

  it("requires a uuid chapter id alongside the manga slug", () => {
    assert.equal(
      getPublishedChapterInputSchema.safeParse({
        slug: "sakura-in-the-afternoon",
        chapterId: "not-a-uuid",
      }).success,
      false,
    );
    assert.equal(
      getPublishedChapterInputSchema.safeParse({
        slug: "sakura-in-the-afternoon",
        chapterId: "00000000-0000-0000-0000-000000000001",
      }).success,
      true,
    );
  });

  it("bounds related manga limit", () => {
    const parsed = relatedMangaInputSchema.parse({
      slug: "sakura-in-the-afternoon",
    });
    assert.equal(parsed.limit, 4);
    assert.equal(
      relatedMangaInputSchema.safeParse({
        slug: "sakura-in-the-afternoon",
        limit: 100,
      }).success,
      false,
    );
  });
});

describe("public catalogue query keys", () => {
  it("scopes list/detail/library keys under the same namespace", () => {
    assert.deepEqual(publicCatalogueQueryKeys.manga(), [
      "public",
      "catalogue",
      "manga",
    ]);
    assert.deepEqual(publicCatalogueQueryKeys.mangaDetail("sakura"), [
      "public",
      "catalogue",
      "manga",
      "detail",
      "sakura",
    ]);
    assert.deepEqual(publicCatalogueQueryKeys.library("user-1"), [
      "public",
      "catalogue",
      "library",
      "user-1",
    ]);
  });

  it("covers bookmark/progress invalidation cases", () => {
    assert.deepEqual(keysInvalidatedByBookmarkToggle(), {
      library: true,
      mangaDetail: false,
    });
    assert.deepEqual(keysInvalidatedByReadingProgress(), {
      library: true,
      mangaProgress: true,
      chapterProgress: true,
      mangaDetail: false,
      chapter: false,
    });
  });
});
