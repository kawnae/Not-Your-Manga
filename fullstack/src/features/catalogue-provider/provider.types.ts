import type { MangaType, SeriesStatus } from "@/features/manga/schema";

export type CatalogueSource = string;

export type NormalizedManga = {
  source: CatalogueSource;
  externalId: string;
  sourceUrl: string;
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
};

export type CataloguePage = {
  items: NormalizedManga[];
  page: number;
  pageSize: number;
  total: number | null;
  hasNextPage: boolean;
};

export type CatalogueSort =
  "relevance" | "popular" | "trending" | "recent" | "title_asc";

export type CatalogueQuery = {
  query?: string;
  genres?: string[];
  mangaTypes?: MangaType[];
  seriesStatus?: SeriesStatus | null;
  releaseYear?: number | null;
  sort?: CatalogueSort;
  page: number;
  pageSize: number;
};

export type DiscoveryKind = "trending" | "popular" | "current";

export interface CatalogueProvider {
  readonly source: CatalogueSource;
  search(input: CatalogueQuery): Promise<CataloguePage>;
  browse(input: CatalogueQuery): Promise<CataloguePage>;
  getByExternalId(externalId: string): Promise<NormalizedManga | null>;
  discover(kind: DiscoveryKind, input: CatalogueQuery): Promise<CataloguePage>;
  random(): Promise<NormalizedManga | null>;
  related(externalId: string, limit: number): Promise<NormalizedManga[]>;
}

export type ProviderErrorCode =
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_RATE_LIMITED"
  | "PROVIDER_TIMEOUT"
  | "PROVIDER_BAD_RESPONSE";

export class CatalogueProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly retryAfterSeconds: number | null;

  constructor(
    code: ProviderErrorCode,
    message: string,
    options?: { cause?: unknown; retryAfterSeconds?: number | null },
  ) {
    super(message, { cause: options?.cause });
    this.name = "CatalogueProviderError";
    this.code = code;
    this.retryAfterSeconds = options?.retryAfterSeconds ?? null;
  }
}
