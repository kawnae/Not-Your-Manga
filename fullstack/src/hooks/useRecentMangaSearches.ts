import { useCallback, useEffect, useState } from "react";

import {
  readRecentMangaSearches,
  removeRecentMangaSearch,
  type RecentMangaSearchItem,
  type RecentMangaSearchSource,
  upsertRecentMangaSearch,
  writeRecentMangaSearches,
} from "@/lib/recent-manga-searches";

/**
 * SSR-safe recent manga search history.
 * Starts empty on the server / first paint, then hydrates from localStorage.
 */
export function useRecentMangaSearches() {
  const [items, setItems] = useState<RecentMangaSearchItem[]>([]);

  useEffect(() => {
    setItems(readRecentMangaSearches());
  }, []);

  const remember = useCallback((source: RecentMangaSearchSource) => {
    setItems((previous) => {
      const next = upsertRecentMangaSearch(previous, source);
      writeRecentMangaSearches(next);
      return next;
    });
  }, []);

  const remove = useCallback((mangaId: string) => {
    setItems((previous) => {
      const next = removeRecentMangaSearch(previous, mangaId);
      writeRecentMangaSearches(next);
      return next;
    });
  }, []);

  return { items, remember, remove };
}
