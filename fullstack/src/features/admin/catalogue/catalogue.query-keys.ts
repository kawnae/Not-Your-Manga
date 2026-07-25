export const adminCatalogueQueryKeys = {
  all: ["admin", "catalogue"] as const,
  overview: () => [...adminCatalogueQueryKeys.all, "overview"] as const,
  manga: () => [...adminCatalogueQueryKeys.all, "manga"] as const,
  mangaList: (filters: unknown) =>
    [...adminCatalogueQueryKeys.manga(), "list", filters] as const,
  mangaDetail: (id: string) =>
    [...adminCatalogueQueryKeys.manga(), "detail", id] as const,
  genres: () => [...adminCatalogueQueryKeys.all, "genres"] as const,
};

export const adminChapterQueryKeys = {
  all: ["admin", "chapters"] as const,
  lists: () => [...adminChapterQueryKeys.all, "list"] as const,
  list: (filters: unknown) =>
    [...adminChapterQueryKeys.lists(), filters] as const,
  detail: (id: string) => [...adminChapterQueryKeys.all, "detail", id] as const,
};

/** Pure helpers for tests — which keys a mutation should touch. */
export function keysInvalidatedByMangaCreate() {
  return {
    overview: true,
    mangaLists: true,
    genres: false,
  } as const;
}

export function keysInvalidatedByMangaUpdate(statusChanged: boolean) {
  return {
    overview: statusChanged,
    mangaLists: true,
    mangaDetail: true,
  } as const;
}

export function keysInvalidatedByMangaDelete() {
  return {
    overview: true,
    mangaLists: true,
    mangaDetail: true,
    chapterLists: true,
  } as const;
}

export function keysInvalidatedByChapterMutation() {
  return {
    overview: true,
    chapterLists: true,
    mangaLists: true,
    mangaDetail: true,
  } as const;
}
