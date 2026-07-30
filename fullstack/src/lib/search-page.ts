import {
  SERIES_STATUSES,
  type SeriesStatus,
} from "../features/manga/schema.ts";

export const SEARCH_SORT_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "updated_at", label: "Recently updated" },
  { value: "published_at", label: "Recently added" },
  { value: "title_asc", label: "Title A–Z" },
  { value: "title_desc", label: "Title Z–A" },
] as const;

export type SearchSortOption = (typeof SEARCH_SORT_OPTIONS)[number]["value"];

export const SEARCH_STATUS_OPTIONS: {
  value: SeriesStatus;
  label: string;
}[] = SERIES_STATUSES.map((status) => ({
  value: status,
  label: status.charAt(0).toUpperCase() + status.slice(1),
}));

export type SearchPageSearch = {
  q: string;
  genres: string[];
  status: SeriesStatus | undefined;
  sort: SearchSortOption;
  page: number;
};

function normalizeGenreList(value: unknown): string[] {
  const raw = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [];

  return [
    ...new Set(
      raw
        .map((entry) => (typeof entry === "string" ? entry.trim() : ""))
        .filter((entry) => entry.length > 0 && entry.length <= 64),
    ),
  ].slice(0, 20);
}

function parseSort(value: unknown): SearchSortOption {
  const match = SEARCH_SORT_OPTIONS.find((option) => option.value === value);
  return match?.value ?? "relevance";
}

function parseStatus(value: unknown): SeriesStatus | undefined {
  if (typeof value !== "string") return undefined;
  return SERIES_STATUSES.includes(value as SeriesStatus)
    ? (value as SeriesStatus)
    : undefined;
}

function parsePage(value: unknown): number {
  const number =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? Number(value)
        : 1;
  if (!Number.isFinite(number)) return 1;
  return Math.min(10_000, Math.max(1, Math.trunc(number)));
}

/** Normalize `/search` URL params for TanStack Router `validateSearch`. */
export function parseSearchPageSearch(
  search: Record<string, unknown>,
): SearchPageSearch {
  const q = typeof search.q === "string" ? search.q.trim().slice(0, 200) : "";
  const sort = parseSort(search.sort);
  return {
    q,
    genres: normalizeGenreList(search.genres),
    status: parseStatus(search.status),
    sort: !q && sort === "relevance" ? "updated_at" : sort,
    page: parsePage(search.page),
  };
}

export function buildSearchPageParams(query: string): SearchPageSearch {
  const q = query.trim().slice(0, 200);
  return {
    q,
    genres: [],
    status: undefined,
    sort: q ? "relevance" : "updated_at",
    page: 1,
  };
}

export function countActiveSearchFilters(search: SearchPageSearch): number {
  return search.genres.length + (search.status ? 1 : 0);
}
