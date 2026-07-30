export const publicCatalogueQueryKeys = {
  all: ["public", "catalogue"] as const,
  manga: () => [...publicCatalogueQueryKeys.all, "manga"] as const,
  mangaList: (filters: unknown) =>
    [...publicCatalogueQueryKeys.manga(), "list", filters] as const,
  liveSearch: (query: string, limit = 6) =>
    [...publicCatalogueQueryKeys.manga(), "live-search", query, limit] as const,
  mangaDetail: (slug: string) =>
    [...publicCatalogueQueryKeys.manga(), "detail", slug] as const,
  chapters: (slug: string) =>
    [...publicCatalogueQueryKeys.manga(), "chapters", slug] as const,
  chapter: (slug: string, chapterId: string) =>
    [...publicCatalogueQueryKeys.manga(), "chapter", slug, chapterId] as const,
  related: (slug: string) =>
    [...publicCatalogueQueryKeys.manga(), "related", slug] as const,
  genres: () => [...publicCatalogueQueryKeys.all, "genres"] as const,
  library: (userId: string) =>
    [...publicCatalogueQueryKeys.all, "library", userId] as const,
  chapterProgress: (userId: string, chapterId: string) =>
    [
      ...publicCatalogueQueryKeys.all,
      "progress",
      "chapter",
      userId,
      chapterId,
    ] as const,
  mangaProgress: (userId: string, mangaId: string) =>
    [
      ...publicCatalogueQueryKeys.all,
      "progress",
      "manga",
      userId,
      mangaId,
    ] as const,
};

/** Pure helpers for tests — which keys a mutation should touch. */
export function keysInvalidatedByBookmarkToggle() {
  return {
    library: true,
    mangaDetail: false,
  } as const;
}

export function keysInvalidatedByReadingProgress() {
  return {
    library: true,
    mangaProgress: true,
    chapterProgress: true,
    mangaDetail: false,
    chapter: false,
  } as const;
}
