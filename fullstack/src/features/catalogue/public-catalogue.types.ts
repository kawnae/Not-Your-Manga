import type { MangaType, SeriesStatus } from "../manga/schema.ts";

export type PublicGenre = {
  id: number;
  slug: string;
  name: string;
};

export type PublicChapterSummary = {
  id: string;
  chapterNumber: number;
  title: string | null;
  volumeNumber: number | null;
  publishedAt: string | null;
};

/**
 * coverUrl is always a same-origin media route path (e.g. `/media/covers/uuid`)
 * — never an R2 object key or signed storage URL.
 */
export type PublicMangaCard = {
  id: string;
  slug: string;
  title: string;
  alternativeTitles: string[];
  synopsis: string;
  author: string;
  mangaType: MangaType;
  seriesStatus: SeriesStatus;
  releaseYear: number | null;
  coverUrl: string | null;
  genres: PublicGenre[];
  ratingAverage: number;
  bookmarkCount: number;
  latestChapter: PublicChapterSummary | null;
};

export type PublicMangaDetail = PublicMangaCard & {
  artist: string | null;
  serialization: string | null;
  publishedChapterCount: number;
  ratingCount: number;
  viewCount: number;
};

export type PublicMangaListResult = {
  items: PublicMangaCard[];
  total: number;
  page: number;
  pageSize: number;
};

/** Compact payload for navigation live-search dropdowns. */
export type PublicMangaLiveSearchItem = {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  author: string;
  genres: PublicGenre[];
  latestChapterLabel: string | null;
};

export type PublicMangaLiveSearchResult = {
  items: PublicMangaLiveSearchItem[];
};

/** Page urls are same-origin media route paths (e.g. `/media/pages/uuid`). */
export type PublicChapterPage = {
  id: string;
  pageNumber: number;
  url: string;
  /** Intrinsic pixel dimensions when known — used to reduce layout shift. */
  width: number | null;
  height: number | null;
};

export type PublicChapterReader = {
  manga: {
    id: string;
    slug: string;
    title: string;
  };
  chapter: {
    id: string;
    chapterNumber: number;
    title: string | null;
    volumeNumber: number | null;
    publishedAt: string | null;
  };
  pages: PublicChapterPage[];
  previousChapterId: string | null;
  nextChapterId: string | null;
};

export type PublicLibraryProgress = {
  chapterId: string;
  chapterNumber: number;
  lastPageNumber: number;
  pageOffsetRatio: number;
  completed: boolean;
  updatedAt: string;
};

export type PublicReadingProgress = {
  chapterId: string;
  chapterNumber: number;
  lastPageNumber: number;
  pageOffsetRatio: number;
  completed: boolean;
  updatedAt: string;
};

export type PublicLibraryItem = {
  manga: PublicMangaCard;
  bookmarkedAt: string;
  progress: PublicLibraryProgress | null;
};

export type PublicLibraryActivity = {
  chaptersRead: number;
  memberSince: string | null;
};
