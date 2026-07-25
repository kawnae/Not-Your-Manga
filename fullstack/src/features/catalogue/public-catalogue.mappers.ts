/**
 * Pure, unit-testable mapping helpers for the public catalogue.
 * No Supabase / server imports here — see public-catalogue.repository.server.ts.
 */

export function buildCoverUrl(
  coverId: string | null | undefined,
): string | null {
  return coverId ? `/media/covers/${coverId}` : null;
}

export function buildPageUrl(pageId: string): string {
  return `/media/pages/${pageId}`;
}

export function formatPublicChapterLabel(
  chapterNumber: number,
  title: string | null,
): string {
  const prefix = `Ch. ${chapterNumber}`;
  return title ? `${prefix} — ${title}` : prefix;
}

export type AdjacentChapterIds = {
  previousChapterId: string | null;
  nextChapterId: string | null;
};

/** Chapter ids must already be ordered ascending by chapter number. */
export function findAdjacentChapterIds(
  orderedChapterIds: string[],
  currentChapterId: string,
): AdjacentChapterIds {
  const index = orderedChapterIds.indexOf(currentChapterId);
  if (index === -1) {
    return { previousChapterId: null, nextChapterId: null };
  }
  return {
    previousChapterId: index > 0 ? orderedChapterIds[index - 1] : null,
    nextChapterId:
      index < orderedChapterIds.length - 1
        ? orderedChapterIds[index + 1]
        : null,
  };
}

/** Pages can be reordered/replaced after a client last recorded progress. */
export function clampPageNumber(
  requestedPageNumber: number,
  readyPageCount: number,
): number {
  if (readyPageCount <= 0) return requestedPageNumber;
  return Math.min(Math.max(1, requestedPageNumber), readyPageCount);
}

export function isChapterComplete(
  pageNumber: number,
  readyPageCount: number,
): boolean {
  return readyPageCount > 0 && pageNumber >= readyPageCount;
}
