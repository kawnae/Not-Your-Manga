import type { MangaType, SeriesStatus } from "@/features/manga/schema";

export type CatalogueManga = {
  localId: string | null;
  source: string;
  externalId: string | null;
  sourceUrl: string | null;
  slug: string;
  title: string;
  alternativeTitles: string[];
  synopsis: string;
  authors: string[];
  artists: string[];
  mangaType: MangaType;
  seriesStatus: SeriesStatus;
  releaseYear: number | null;
  coverUrl: string | null;
  genres: string[];
  totalChapters: number | null;
  totalVolumes: number | null;
  metadataUpdatedAt: string | null;
  ratingAverage: number;
  ratingCount: number;
  trackedCount: number;
  commentCount: number;
  stale: boolean;
};

export type CatalogueListResult = {
  items: CatalogueManga[];
  page: number;
  pageSize: number;
  total: number | null;
  hasNextPage: boolean;
  source: string;
  providerConfigured: boolean;
};

export type CatalogueLiveSearchResult = { items: CatalogueManga[] };
