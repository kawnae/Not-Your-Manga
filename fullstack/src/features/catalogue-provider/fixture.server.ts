import type {
  CataloguePage,
  CatalogueProvider,
  CatalogueQuery,
  DiscoveryKind,
  NormalizedManga,
} from "./provider.types.ts";
import { createProviderMangaSlug } from "./provider-slug.ts";

export const PROVIDER_FIXTURES: readonly NormalizedManga[] = [
  {
    source: "fixture",
    externalId: "blue-orbit-1",
    sourceUrl: "https://example.test/manga/blue-orbit-1",
    slug: createProviderMangaSlug("fixture", "blue-orbit-1", "Blue Orbit"),
    title: "Blue Orbit",
    alternativeTitles: ["Ao no Kidou"],
    synopsis:
      "A cartographer follows a moving island across an impossible sea.",
    authors: ["Mina Hara"],
    artists: ["Mina Hara"],
    mangaType: "manga",
    seriesStatus: "ongoing",
    releaseYear: 2022,
    coverUrl: "https://example.test/covers/blue-orbit.webp",
    genres: ["Adventure", "Fantasy"],
    totalChapters: null,
    totalVolumes: 8,
    metadataUpdatedAt: "2026-01-01T00:00:00.000Z",
  },
  {
    source: "fixture",
    externalId: "after-rain-2",
    sourceUrl: "https://example.test/manga/after-rain-2",
    slug: createProviderMangaSlug(
      "fixture",
      "after-rain-2",
      "After the Last Rain",
    ),
    title: "After the Last Rain",
    alternativeTitles: [],
    synopsis: "Two rivals rebuild a flooded city one rooftop at a time.",
    authors: ["Seo Ji-an"],
    artists: ["Park Min"],
    mangaType: "manhwa",
    seriesStatus: "completed",
    releaseYear: 2020,
    coverUrl: "https://example.test/covers/after-rain.webp",
    genres: ["Drama", "Romance"],
    totalChapters: 84,
    totalVolumes: null,
    metadataUpdatedAt: "2025-12-20T00:00:00.000Z",
  },
  {
    source: "fixture",
    externalId: "jade-engine-3",
    sourceUrl: "https://example.test/manga/jade-engine-3",
    slug: createProviderMangaSlug(
      "fixture",
      "jade-engine-3",
      "The Jade Engine",
    ),
    title: "The Jade Engine",
    alternativeTitles: [],
    synopsis:
      "An engineer wakes an ancient machine beneath the imperial capital.",
    authors: ["Lin Qiao"],
    artists: ["Wu Ren"],
    mangaType: "manhua",
    seriesStatus: "hiatus",
    releaseYear: 2023,
    coverUrl: null,
    genres: ["Action", "Sci-Fi"],
    totalChapters: 31,
    totalVolumes: 4,
    metadataUpdatedAt: null,
  },
];

function matches(item: NormalizedManga, query: CatalogueQuery): boolean {
  const needle = query.query?.trim().toLocaleLowerCase();
  if (
    needle &&
    ![item.title, ...item.alternativeTitles, ...item.authors, ...item.genres]
      .join(" ")
      .toLocaleLowerCase()
      .includes(needle)
  ) {
    return false;
  }
  if (query.mangaTypes?.length && !query.mangaTypes.includes(item.mangaType)) {
    return false;
  }
  if (query.seriesStatus && item.seriesStatus !== query.seriesStatus)
    return false;
  if (query.releaseYear && item.releaseYear !== query.releaseYear) return false;
  if (
    query.genres?.length &&
    !query.genres.every((genre) =>
      item.genres.some(
        (candidate) => candidate.toLowerCase() === genre.toLowerCase(),
      ),
    )
  ) {
    return false;
  }
  return true;
}

function paginate(
  items: NormalizedManga[],
  query: CatalogueQuery,
): CataloguePage {
  const ordered =
    query.sort === "title_asc"
      ? items.slice().sort((a, b) => a.title.localeCompare(b.title))
      : items;
  const start = (query.page - 1) * query.pageSize;
  return {
    items: ordered.slice(start, start + query.pageSize),
    page: query.page,
    pageSize: query.pageSize,
    total: ordered.length,
    hasNextPage: start + query.pageSize < ordered.length,
  };
}

export class FixtureCatalogueProvider implements CatalogueProvider {
  readonly source = "fixture";

  async search(input: CatalogueQuery): Promise<CataloguePage> {
    return paginate(
      PROVIDER_FIXTURES.filter((item) => matches(item, input)),
      input,
    );
  }

  async browse(input: CatalogueQuery): Promise<CataloguePage> {
    return this.search(input);
  }

  async getByExternalId(externalId: string): Promise<NormalizedManga | null> {
    return (
      PROVIDER_FIXTURES.find((item) => item.externalId === externalId) ?? null
    );
  }

  async discover(
    _kind: DiscoveryKind,
    input: CatalogueQuery,
  ): Promise<CataloguePage> {
    return paginate([...PROVIDER_FIXTURES], input);
  }

  async random(): Promise<NormalizedManga | null> {
    return PROVIDER_FIXTURES[0] ?? null;
  }

  async related(externalId: string, limit: number): Promise<NormalizedManga[]> {
    return PROVIDER_FIXTURES.filter(
      (item) => item.externalId !== externalId,
    ).slice(0, limit);
  }
}
