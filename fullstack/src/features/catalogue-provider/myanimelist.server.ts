import { z } from "zod";

import { createProviderMangaSlug } from "./provider-slug.ts";
import {
  providerJsonRequest,
  type ProviderHttpOptions,
} from "./provider-http.server.ts";
import {
  CatalogueProviderError,
  type CataloguePage,
  type CatalogueProvider,
  type CatalogueQuery,
  type DiscoveryKind,
  type NormalizedManga,
} from "./provider.types.ts";

const MAL_API_ORIGIN = "https://api.myanimelist.net/v2";
const MAL_SOURCE = "myanimelist";
const MAX_RANDOM_OFFSET = 5_000;

const MAL_FIELDS = [
  "id",
  "title",
  "main_picture",
  "alternative_titles",
  "start_date",
  "synopsis",
  "media_type",
  "status",
  "genres",
  "num_volumes",
  "num_chapters",
  "authors",
  "updated_at",
].join(",");

const malPersonSchema = z
  .object({
    id: z.number().int().nonnegative(),
    first_name: z.string().optional().default(""),
    last_name: z.string().optional().default(""),
  })
  .passthrough();

const malMangaSchema = z
  .object({
    id: z.number().int().positive(),
    title: z.string().trim().min(1),
    main_picture: z
      .object({
        medium: z.string().url().optional(),
        large: z.string().url().optional(),
      })
      .passthrough()
      .optional(),
    alternative_titles: z
      .object({
        synonyms: z.array(z.string()).optional().default([]),
        en: z.string().optional(),
        ja: z.string().optional(),
      })
      .passthrough()
      .optional(),
    start_date: z.string().optional(),
    synopsis: z.string().optional().default(""),
    media_type: z.string().optional().default("manga"),
    status: z.string().optional().default("currently_publishing"),
    genres: z
      .array(
        z
          .object({ id: z.number().int().nonnegative(), name: z.string() })
          .passthrough(),
      )
      .optional()
      .default([]),
    num_volumes: z.number().int().nonnegative().optional().default(0),
    num_chapters: z.number().int().nonnegative().optional().default(0),
    authors: z
      .array(
        z
          .object({ node: malPersonSchema, role: z.string().optional() })
          .passthrough(),
      )
      .optional()
      .default([]),
    updated_at: z.string().optional(),
    related_manga: z
      .array(
        z
          .object({ node: z.unknown(), relation_type: z.string().optional() })
          .passthrough(),
      )
      .optional()
      .default([]),
  })
  .passthrough();

const malListSchema = z
  .object({
    data: z.array(z.object({ node: malMangaSchema }).passthrough()),
    paging: z
      .object({
        next: z.string().url().optional(),
        previous: z.string().url().optional(),
      })
      .passthrough()
      .optional()
      .default({}),
  })
  .passthrough();

function uniqueStrings(values: Array<string | undefined>): string[] {
  return [
    ...new Set(
      values
        .map((value) => value?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  ];
}

function personName(person: z.infer<typeof malPersonSchema>): string {
  return [person.first_name, person.last_name].filter(Boolean).join(" ").trim();
}

function mangaType(value: string): NormalizedManga["mangaType"] {
  if (value === "manhwa") return "manhwa";
  if (value === "manhua") return "manhua";
  return "manga";
}

function seriesStatus(value: string): NormalizedManga["seriesStatus"] {
  switch (value) {
    case "finished":
      return "completed";
    case "on_hiatus":
      return "hiatus";
    case "discontinued":
      return "cancelled";
    default:
      return "ongoing";
  }
}

function nullableCount(value: number): number | null {
  return value > 0 ? value : null;
}

function normalizedDate(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date.toISOString();
}

export function normalizeMyAnimeListManga(raw: unknown): NormalizedManga {
  const manga = malMangaSchema.parse(raw);
  const authors: string[] = [];
  const artists: string[] = [];
  for (const credit of manga.authors) {
    const name = personName(credit.node);
    if (!name) continue;
    const role = credit.role ?? "";
    if (/art/i.test(role)) artists.push(name);
    if (!/art/i.test(role) || /story|original/i.test(role)) authors.push(name);
  }

  const externalId = String(manga.id);
  return {
    source: MAL_SOURCE,
    externalId,
    sourceUrl: `https://myanimelist.net/manga/${externalId}`,
    slug: createProviderMangaSlug(MAL_SOURCE, externalId, manga.title),
    title: manga.title,
    alternativeTitles: uniqueStrings([
      ...(manga.alternative_titles?.synonyms ?? []),
      manga.alternative_titles?.en,
      manga.alternative_titles?.ja,
    ]).filter((title) => title !== manga.title),
    synopsis: manga.synopsis.trim(),
    authors: uniqueStrings(authors),
    artists: uniqueStrings(artists),
    mangaType: mangaType(manga.media_type),
    seriesStatus: seriesStatus(manga.status),
    releaseYear: /^\d{4}/.test(manga.start_date ?? "")
      ? Number((manga.start_date ?? "").slice(0, 4))
      : null,
    coverUrl: manga.main_picture?.large ?? manga.main_picture?.medium ?? null,
    genres: uniqueStrings(manga.genres.map((genre) => genre.name)),
    totalChapters: nullableCount(manga.num_chapters),
    totalVolumes: nullableCount(manga.num_volumes),
    metadataUpdatedAt: normalizedDate(manga.updated_at),
  };
}

function matchesFilters(item: NormalizedManga, input: CatalogueQuery): boolean {
  if (input.mangaTypes?.length && !input.mangaTypes.includes(item.mangaType))
    return false;
  if (input.seriesStatus && item.seriesStatus !== input.seriesStatus)
    return false;
  if (input.releaseYear && item.releaseYear !== input.releaseYear) return false;
  if (
    input.genres?.length &&
    !input.genres.every((genre) =>
      item.genres.some(
        (candidate) => candidate.toLowerCase() === genre.toLowerCase(),
      ),
    )
  )
    return false;
  return true;
}

function pageFromPayload(
  payload: unknown,
  input: CatalogueQuery,
): CataloguePage {
  const parsed = malListSchema.safeParse(payload);
  if (!parsed.success) {
    throw new CatalogueProviderError(
      "PROVIDER_BAD_RESPONSE",
      "MyAnimeList returned an unexpected response.",
      { cause: parsed.error },
    );
  }
  let items = parsed.data.data
    .map(({ node }) => normalizeMyAnimeListManga(node))
    .filter((item) => matchesFilters(item, input));
  if (input.sort === "title_asc") {
    items = items.slice().sort((a, b) => a.title.localeCompare(b.title));
  }
  return {
    items,
    page: input.page,
    pageSize: input.pageSize,
    total: null,
    hasNextPage: Boolean(parsed.data.paging.next),
  };
}

type MyAnimeListProviderOptions = ProviderHttpOptions & {
  random?: () => number;
};

export class MyAnimeListCatalogueProvider implements CatalogueProvider {
  readonly source = MAL_SOURCE;
  readonly #clientId: string;
  readonly #httpOptions: ProviderHttpOptions;
  readonly #random: () => number;

  constructor(clientId: string, options: MyAnimeListProviderOptions = {}) {
    const normalizedClientId = clientId.trim();
    if (!normalizedClientId) {
      throw new CatalogueProviderError(
        "PROVIDER_NOT_CONFIGURED",
        "MyAnimeList catalogue access is not configured.",
      );
    }
    this.#clientId = normalizedClientId;
    this.#httpOptions = options;
    this.#random = options.random ?? Math.random;
  }

  async #request(
    path: string,
    params: Record<string, string | number>,
  ): Promise<unknown> {
    const url = new URL(path, MAL_API_ORIGIN);
    for (const [name, value] of Object.entries(params))
      url.searchParams.set(name, String(value));
    return providerJsonRequest(
      url.toString(),
      { headers: { "X-MAL-CLIENT-ID": this.#clientId } },
      this.#httpOptions,
    );
  }

  async #ranking(
    input: CatalogueQuery,
    rankingType: "all" | "bypopularity",
  ): Promise<CataloguePage> {
    const payload = await this.#request("/v2/manga/ranking", {
      ranking_type: rankingType,
      limit: input.pageSize,
      offset: (input.page - 1) * input.pageSize,
      fields: MAL_FIELDS,
    });
    return pageFromPayload(payload, input);
  }

  async search(input: CatalogueQuery): Promise<CataloguePage> {
    const query = input.query?.trim();
    if (!query) return this.browse(input);
    const payload = await this.#request("/v2/manga", {
      q: query,
      limit: input.pageSize,
      offset: (input.page - 1) * input.pageSize,
      fields: MAL_FIELDS,
    });
    return pageFromPayload(payload, input);
  }

  async browse(input: CatalogueQuery): Promise<CataloguePage> {
    return this.#ranking(
      input,
      input.sort === "popular" ? "bypopularity" : "all",
    );
  }

  async getByExternalId(externalId: string): Promise<NormalizedManga | null> {
    if (!/^\d+$/.test(externalId)) return null;
    const payload = await this.#request(`/v2/manga/${externalId}`, {
      fields: `${MAL_FIELDS},related_manga`,
    });
    try {
      return normalizeMyAnimeListManga(payload);
    } catch (cause) {
      throw new CatalogueProviderError(
        "PROVIDER_BAD_RESPONSE",
        "MyAnimeList returned an unexpected manga response.",
        { cause },
      );
    }
  }

  async discover(
    kind: DiscoveryKind,
    input: CatalogueQuery,
  ): Promise<CataloguePage> {
    return this.#ranking(input, kind === "current" ? "all" : "bypopularity");
  }

  async random(): Promise<NormalizedManga | null> {
    const offset = Math.floor(
      Math.max(0, Math.min(0.999999, this.#random())) * MAX_RANDOM_OFFSET,
    );
    const page = await this.#ranking({ page: offset + 1, pageSize: 1 }, "all");
    return page.items[0] ?? null;
  }

  async related(externalId: string, limit: number): Promise<NormalizedManga[]> {
    if (!/^\d+$/.test(externalId)) return [];
    const payload = await this.#request(`/v2/manga/${externalId}`, {
      fields: "related_manga",
    });
    const parsed = malMangaSchema.safeParse(payload);
    if (!parsed.success) {
      throw new CatalogueProviderError(
        "PROVIDER_BAD_RESPONSE",
        "MyAnimeList returned an unexpected related-manga response.",
        { cause: parsed.error },
      );
    }
    return parsed.data.related_manga
      .slice(0, Math.max(0, Math.min(limit, 24)))
      .map(({ node }) => normalizeMyAnimeListManga(node));
  }
}
