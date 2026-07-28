/**
 * Pure helpers for reader position, restore, completion, and continue CTA.
 * No DOM / Supabase imports — kept deterministic for unit tests.
 */

export type PageLayoutRect = {
  pageNumber: number;
  /** Absolute document Y of the page top edge. */
  top: number;
  height: number;
};

export type ReaderPosition = {
  pageNumber: number;
  pageOffsetRatio: number;
  chapterProgress: number;
};

export type SavedProgressSnapshot = {
  pageNumber: number;
  pageOffsetRatio: number;
  completed: boolean;
};

const RATIO_SAVE_EPSILON = 0.02;
const COMPLETION_OFFSET_THRESHOLD = 0.95;

export function clampPageOffsetRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function clampPageNumberAgainstCount(
  requestedPageNumber: number,
  readyPageCount: number,
): number {
  if (readyPageCount <= 0) {
    return Math.max(1, Math.trunc(requestedPageNumber) || 1);
  }
  return Math.min(
    Math.max(1, Math.trunc(requestedPageNumber) || 1),
    readyPageCount,
  );
}

/** Overall chapter progress from 0–1 using page index + within-page ratio. */
export function chapterProgressRatio(
  pageNumber: number,
  pageOffsetRatio: number,
  pageCount: number,
): number {
  if (pageCount <= 0) return 0;
  const clampedPage = clampPageNumberAgainstCount(pageNumber, pageCount);
  const ratio = clampPageOffsetRatio(pageOffsetRatio);
  return Math.min(1, Math.max(0, (clampedPage - 1 + ratio) / pageCount));
}

/**
 * Complete when the reader is on the final ready page and near its bottom.
 * Avoids marking complete from a whole-document percentage alone.
 */
export function isReadingPositionComplete(
  pageNumber: number,
  pageOffsetRatio: number,
  readyPageCount: number,
): boolean {
  if (readyPageCount <= 0) return false;
  const clampedPage = clampPageNumberAgainstCount(pageNumber, readyPageCount);
  if (clampedPage < readyPageCount) return false;
  return clampPageOffsetRatio(pageOffsetRatio) >= COMPLETION_OFFSET_THRESHOLD;
}

/**
 * Resolve the page intersecting a viewport anchor (default: centre of the
 * area below a fixed header).
 */
export function resolvePositionFromPageLayouts(
  pages: PageLayoutRect[],
  scrollY: number,
  viewportHeight: number,
  headerOffset = 0,
): ReaderPosition {
  if (pages.length === 0) {
    return { pageNumber: 1, pageOffsetRatio: 0, chapterProgress: 0 };
  }

  const readableHeight = Math.max(1, viewportHeight - headerOffset);
  const anchorY = scrollY + headerOffset + readableHeight / 2;

  let active = pages[0]!;
  for (const page of pages) {
    if (page.height <= 0) continue;
    if (anchorY >= page.top) {
      active = page;
    }
    if (anchorY >= page.top && anchorY < page.top + page.height) {
      active = page;
      break;
    }
  }

  const rawOffset =
    active.height > 0 ? (anchorY - active.top) / active.height : 0;
  const pageOffsetRatio = clampPageOffsetRatio(rawOffset);
  const pageNumber = active.pageNumber;

  return {
    pageNumber,
    pageOffsetRatio,
    chapterProgress: chapterProgressRatio(
      pageNumber,
      pageOffsetRatio,
      pages.length,
    ),
  };
}

/**
 * Scroll top that places the saved within-page point just below the fixed
 * reader header (instant restore — caller should not use smooth scrolling).
 */
export function calculateRestoreScrollTop(
  pageAbsoluteTop: number,
  pageHeight: number,
  pageOffsetRatio: number,
  headerHeight: number,
): number {
  const ratio = clampPageOffsetRatio(pageOffsetRatio);
  const safeHeight = Math.max(0, pageHeight);
  return Math.max(
    0,
    pageAbsoluteTop + safeHeight * ratio - Math.max(0, headerHeight),
  );
}

/** Clamp a saved page/ratio against the live ordered page list. */
export function clampSavedProgressToPages(
  lastPageNumber: number,
  pageOffsetRatio: number,
  livePageNumbers: number[],
): { pageNumber: number; pageOffsetRatio: number } {
  const ratio = clampPageOffsetRatio(pageOffsetRatio);
  if (livePageNumbers.length === 0) {
    return { pageNumber: 1, pageOffsetRatio: ratio };
  }

  const ordered = [...livePageNumbers].sort((a, b) => a - b);
  if (ordered.includes(lastPageNumber)) {
    return { pageNumber: lastPageNumber, pageOffsetRatio: ratio };
  }

  // Prefer the greatest live page still <= saved; otherwise the first page.
  let fallback = ordered[0]!;
  for (const page of ordered) {
    if (page <= lastPageNumber) fallback = page;
    else break;
  }
  return { pageNumber: fallback, pageOffsetRatio: ratio };
}

export function shouldPersistProgress(
  next: SavedProgressSnapshot,
  lastSaved: SavedProgressSnapshot | null,
): boolean {
  if (!lastSaved) return true;
  if (next.pageNumber !== lastSaved.pageNumber) return true;
  if (next.completed !== lastSaved.completed) return true;
  return (
    Math.abs(next.pageOffsetRatio - lastSaved.pageOffsetRatio) >=
    RATIO_SAVE_EPSILON
  );
}

/** Gate writes until the initial restore (if any) has finished. */
export function shouldAttemptSave(options: {
  restorationDone: boolean;
  next: SavedProgressSnapshot;
  lastSaved: SavedProgressSnapshot | null;
}): boolean {
  if (!options.restorationDone) return false;
  return shouldPersistProgress(options.next, options.lastSaved);
}

export function continueReadingLabel(chapterNumber: number): string {
  return `Continue Ch. ${chapterNumber}`;
}

/**
 * Inspect a CatalogueResult-shaped payload. HTTP 200 alone is not success.
 */
export function assertCatalogueOk<T>(
  result: { ok: true; data: T } | { ok: false; error: { message: string } },
): T {
  if (!result.ok) {
    throw new Error(result.error.message || "Could not save reading progress.");
  }
  return result.data;
}
