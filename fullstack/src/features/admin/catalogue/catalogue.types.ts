import type {
  MangaType,
  PublicationStatus,
  SeriesStatus,
} from "../../manga/schema.ts";

export type AdminGenre = {
  id: number;
  slug: string;
  name: string;
};

export type AdminMangaListItem = {
  id: string;
  title: string;
  alternativeTitles: string[];
  slug: string;
  synopsis: string;
  author: string;
  artist: string | null;
  serialization: string | null;
  mangaType: MangaType;
  seriesStatus: SeriesStatus;
  publicationStatus: PublicationStatus;
  releaseYear: number | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  genres: AdminGenre[];
  /** Always null until R2 signed reads exist. */
  hasActiveCover: boolean;
  publishedChapterCount: number;
  totalChapterCount: number;
  ratingAverage: number;
  ratingCount: number;
  bookmarkCount: number;
  latestChapterLabel: string;
};

export type AdminMangaDetail = AdminMangaListItem & {
  genreIds: number[];
};

export type AdminMangaListResult = {
  items: AdminMangaListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminOverviewMetrics = {
  totalManga: number;
  publishedManga: number;
  draftManga: number;
  archivedManga: number;
  publishedChapters: number;
  draftChapters: number;
  recentManga: AdminMangaListItem[];
};
