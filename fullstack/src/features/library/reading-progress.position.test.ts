import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  assertCatalogueOk,
  calculateRestoreScrollTop,
  chapterProgressRatio,
  clampPageOffsetRatio,
  clampSavedProgressToPages,
  continueReadingLabel,
  isReadingPositionComplete,
  resolvePositionFromPageLayouts,
  shouldPersistProgress,
  shouldAttemptSave,
} from "./reading-progress.position.ts";
import {
  pageOffsetRatioSchema,
  readingProgressUpsertInputSchema,
} from "./schema.ts";

describe("pageOffsetRatioSchema", () => {
  it("accepts 0 through 1 and rejects out of range", () => {
    assert.equal(pageOffsetRatioSchema.parse(0), 0);
    assert.equal(pageOffsetRatioSchema.parse(0.5), 0.5);
    assert.equal(pageOffsetRatioSchema.parse(1), 1);
    assert.throws(() => pageOffsetRatioSchema.parse(-0.01));
    assert.throws(() => pageOffsetRatioSchema.parse(1.01));
  });
});

describe("readingProgressUpsertInputSchema", () => {
  it("defaults pageOffsetRatio and rejects privileged user ids", () => {
    const parsed = readingProgressUpsertInputSchema.parse({
      chapterId: "00000000-0000-0000-0000-000000000001",
      lastPageNumber: 3,
    });
    assert.equal(parsed.pageOffsetRatio, 0);
    assert.equal(parsed.completed, false);

    assert.throws(() =>
      readingProgressUpsertInputSchema.parse({
        chapterId: "00000000-0000-0000-0000-000000000001",
        lastPageNumber: 1,
        pageOffsetRatio: 1.5,
      }),
    );
    assert.throws(() =>
      readingProgressUpsertInputSchema.parse({
        chapterId: "00000000-0000-0000-0000-000000000001",
        lastPageNumber: 1,
        pageOffsetRatio: 0.2,
        userId: "00000000-0000-0000-0000-000000000002",
      }),
    );
  });
});

describe("reading progress position helpers", () => {
  it("clamps ratios and restores scroll offsets below the header", () => {
    assert.equal(clampPageOffsetRatio(-1), 0);
    assert.equal(clampPageOffsetRatio(2), 1);
    assert.equal(clampPageOffsetRatio(Number.NaN), 0);
    assert.equal(
      calculateRestoreScrollTop(1000, 800, 0.5, 72),
      1000 + 400 - 72,
    );
  });

  it("resolves the page intersecting the viewport centre below the header", () => {
    const pages = [
      { pageNumber: 1, top: 0, height: 1000 },
      { pageNumber: 2, top: 1010, height: 2000 },
      { pageNumber: 3, top: 3020, height: 1000 },
    ];
    const midPage2 = resolvePositionFromPageLayouts(pages, 1400, 800, 72);
    assert.equal(midPage2.pageNumber, 2);
    assert.ok(midPage2.pageOffsetRatio > 0.1);
    assert.ok(midPage2.chapterProgress > 0.3);
    assert.ok(midPage2.chapterProgress < 0.9);
  });

  it("computes chapter progress and completion from page + ratio", () => {
    assert.equal(chapterProgressRatio(1, 0, 4), 0);
    assert.equal(chapterProgressRatio(2, 0.5, 4), 0.375);
    assert.equal(isReadingPositionComplete(4, 0.94, 4), false);
    assert.equal(isReadingPositionComplete(4, 0.95, 4), true);
    assert.equal(isReadingPositionComplete(3, 1, 4), false);
  });

  it("clamps missing pages after reorder or removal", () => {
    assert.deepEqual(clampSavedProgressToPages(5, 0.6, [1, 2, 3, 4]), {
      pageNumber: 4,
      pageOffsetRatio: 0.6,
    });
    assert.deepEqual(clampSavedProgressToPages(2, 1.5, [1, 3, 4]), {
      pageNumber: 1,
      pageOffsetRatio: 1,
    });
    assert.deepEqual(clampSavedProgressToPages(3, 0.25, [1, 2, 3]), {
      pageNumber: 3,
      pageOffsetRatio: 0.25,
    });
  });

  it("skips duplicate saves and requires meaningful movement", () => {
    const saved = {
      pageNumber: 2,
      pageOffsetRatio: 0.4,
      completed: false,
    };
    assert.equal(shouldPersistProgress(saved, saved), false);
    assert.equal(
      shouldPersistProgress({ ...saved, pageOffsetRatio: 0.41 }, saved),
      false,
    );
    assert.equal(
      shouldPersistProgress({ ...saved, pageOffsetRatio: 0.43 }, saved),
      true,
    );
    assert.equal(
      shouldPersistProgress({ ...saved, pageNumber: 3 }, saved),
      true,
    );
  });

  it("does not save before initial restoration completes", () => {
    const next = {
      pageNumber: 1,
      pageOffsetRatio: 0.5,
      completed: false,
    };
    assert.equal(
      shouldAttemptSave({
        restorationDone: false,
        next,
        lastSaved: null,
      }),
      false,
    );
    assert.equal(
      shouldAttemptSave({
        restorationDone: true,
        next,
        lastSaved: null,
      }),
      true,
    );
  });

  it("treats CatalogueResult ok:false as an error even on HTTP 200", () => {
    assert.throws(
      () =>
        assertCatalogueOk({
          ok: false,
          error: { message: "Community access required." },
        }),
      /Community access required/,
    );
    assert.deepEqual(
      assertCatalogueOk({
        ok: true,
        data: { chapterId: "c1", lastPageNumber: 2, pageOffsetRatio: 0.3 },
      }),
      { chapterId: "c1", lastPageNumber: 2, pageOffsetRatio: 0.3 },
    );
  });

  it("labels the continue button and falls back without progress", () => {
    assert.equal(continueReadingLabel(12), "Continue Ch. 12");
    assert.equal(continueReadingLabel(0), "Continue Ch. 0");
  });
});
