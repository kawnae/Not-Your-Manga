import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SlidersHorizontal, X } from "lucide-react";

import { MangaCard } from "@/components/MangaCard";
import { MangaSearchField } from "@/components/search/MangaSearchField";
import { PublicPageShell } from "@/components/PublicPageShell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  listPublicGenres,
  listPublishedManga,
} from "@/features/catalogue/public-catalogue.functions";
import { publicCatalogueQueryKeys } from "@/features/catalogue/public-catalogue.query-keys";
import type { PublicGenre } from "@/features/catalogue/public-catalogue.types";
import {
  countActiveSearchFilters,
  parseSearchPageSearch,
  SEARCH_SORT_OPTIONS,
  SEARCH_STATUS_OPTIONS,
  type SearchPageSearch,
  type SearchSortOption,
} from "@/lib/search-page";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>) =>
    parseSearchPageSearch(search),
  head: ({ match }) => {
    const q = match.search.q;
    const title = q
      ? `Search “${q}” — NotYourManga`
      : "Search manga — NotYourManga";
    return {
      meta: [
        { title },
        {
          name: "description",
          content:
            "Search the curated published manga catalogue on NotYourManga.",
        },
        { property: "og:title", content: title },
        { property: "og:url", content: toAbsolutePublicUrl("/search") },
      ],
      links: [{ rel: "canonical", href: toAbsolutePublicUrl("/search") }],
    };
  },
  component: SearchPage,
});

function SearchPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });
  const [draftQuery, setDraftQuery] = useState(search.q);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [draftGenres, setDraftGenres] = useState(search.genres);
  const [draftStatus, setDraftStatus] = useState(search.status);
  const [draftSort, setDraftSort] = useState(search.sort);

  useEffect(() => {
    setDraftQuery(search.q);
    setDraftGenres(search.genres);
    setDraftStatus(search.status);
    setDraftSort(search.sort);
  }, [search.q, search.genres, search.status, search.sort]);

  const genresQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.genres(),
    queryFn: async () => {
      const result = await listPublicGenres();
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    staleTime: 60_000,
  });

  const listFilters = useMemo(
    () => ({
      search: search.q,
      genreSlugs: search.genres,
      seriesStatus: search.status ?? null,
      sort: search.sort,
      page: search.page,
      pageSize: PAGE_SIZE,
    }),
    [search],
  );

  const mangaQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.mangaList(listFilters),
    queryFn: async () => {
      const result = await listPublishedManga({
        data: {
          search: search.q,
          genreSlugs: search.genres,
          seriesStatus: search.status ?? null,
          sort: search.sort,
          page: search.page,
          pageSize: PAGE_SIZE,
        },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const totalPages = mangaQuery.data
    ? Math.max(1, Math.ceil(mangaQuery.data.total / PAGE_SIZE))
    : 1;
  const safePage = Math.min(search.page, totalPages);
  const activeFilterCount = countActiveSearchFilters(search);

  function updateSearch(patch: Partial<SearchPageSearch>) {
    void navigate({
      search: (previous) => ({
        ...previous,
        ...patch,
        page: patch.page ?? 1,
      }),
    });
  }

  function submitQuery(event: FormEvent) {
    event.preventDefault();
    const q = draftQuery.trim();
    updateSearch({
      q,
      sort:
        q && search.sort === "updated_at" && !search.q
          ? "relevance"
          : !q && search.sort === "relevance"
            ? "updated_at"
            : search.sort,
    });
  }

  function clearFilters() {
    updateSearch({
      q: search.q,
      genres: [],
      status: undefined,
      sort: search.q ? "relevance" : "updated_at",
      page: 1,
    });
    setDraftGenres([]);
    setDraftStatus(undefined);
    setDraftSort(search.q ? "relevance" : "updated_at");
    setMobileFiltersOpen(false);
  }

  function applyMobileFilters() {
    updateSearch({
      genres: draftGenres,
      status: draftStatus,
      sort: draftSort,
      page: 1,
    });
    setMobileFiltersOpen(false);
  }

  const summary = search.q
    ? `${mangaQuery.data?.total ?? 0} result${
        (mangaQuery.data?.total ?? 0) === 1 ? "" : "s"
      } for “${search.q}”`
    : "Browse published manga";

  return (
    <PublicPageShell>
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="mb-8 max-w-2xl">
          <p className="font-meta text-xs uppercase tracking-[0.18em] text-muted-foreground">
            Search
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
            Find manga
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Search the curated published catalogue by title, alternative title,
            or author.
          </p>
        </div>

        <form onSubmit={submitQuery} className="mb-6">
          <MangaSearchField
            id="advanced-manga-search"
            value={draftQuery}
            onChange={setDraftQuery}
            size="page"
            className="max-w-2xl"
            advancedSlot={
              <button
                type="submit"
                className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Search
              </button>
            }
          />
        </form>

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="font-meta text-sm text-muted-foreground">{summary}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setMobileFiltersOpen(true)}
          >
            <SlidersHorizontal className="size-4" />
            Filters
            {activeFilterCount > 0 ? (
              <span className="ml-1 rounded-full bg-primary px-1.5 text-[0.6875rem] text-primary-foreground">
                {activeFilterCount}
              </span>
            ) : null}
          </Button>
        </div>

        <div className="grid gap-8 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="hidden lg:block">
            <SearchFiltersPanel
              genres={genresQuery.data ?? []}
              genresLoading={genresQuery.isLoading}
              selectedGenres={search.genres}
              status={search.status}
              sort={search.sort}
              onGenresChange={(genres) => updateSearch({ genres })}
              onStatusChange={(status) => updateSearch({ status })}
              onSortChange={(sort) => updateSearch({ sort })}
              onClear={clearFilters}
            />
          </aside>

          <div className="min-w-0">
            {mangaQuery.isLoading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {Array.from({ length: 12 }).map((_, index) => (
                  <div
                    key={index}
                    className="aspect-[3/4] animate-pulse rounded-md bg-surface"
                  />
                ))}
              </div>
            ) : mangaQuery.isError ? (
              <div className="rounded-md border border-border bg-card p-8 text-center">
                <p className="text-sm text-muted-foreground">
                  Could not load search results. Please try again.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => void mangaQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : mangaQuery.data && mangaQuery.data.items.length === 0 ? (
              <div className="rounded-md border border-border bg-card p-8 text-center">
                <p className="text-sm text-foreground">
                  No manga matched
                  {search.q ? ` “${search.q}”` : " these filters"}.
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Try a different query or clear the active filters.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              </div>
            ) : mangaQuery.data ? (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {mangaQuery.data.items.map((manga) => (
                    <MangaCard key={manga.id} manga={manga} />
                  ))}
                </div>

                {totalPages > 1 ? (
                  <nav
                    aria-label="Search pagination"
                    className="mt-10 flex items-center justify-center gap-3"
                  >
                    <PaginationLink
                      search={{ ...search, page: safePage - 1 }}
                      disabled={safePage <= 1}
                      label="Previous page"
                    >
                      Previous
                    </PaginationLink>
                    <span className="font-meta text-sm text-muted-foreground">
                      Page {safePage} of {totalPages}
                    </span>
                    <PaginationLink
                      search={{ ...search, page: safePage + 1 }}
                      disabled={safePage >= totalPages}
                      label="Next page"
                    >
                      Next
                    </PaginationLink>
                  </nav>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </main>

      <Sheet open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
          </SheetHeader>
          <div className="mt-4">
            <SearchFiltersPanel
              genres={genresQuery.data ?? []}
              genresLoading={genresQuery.isLoading}
              selectedGenres={draftGenres}
              status={draftStatus}
              sort={draftSort}
              onGenresChange={setDraftGenres}
              onStatusChange={setDraftStatus}
              onSortChange={setDraftSort}
              onClear={clearFilters}
              compact
            />
          </div>
          <SheetFooter className="mt-6 flex-row gap-2 sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={clearFilters}
            >
              Clear
            </Button>
            <Button
              type="button"
              className="flex-1"
              onClick={applyMobileFilters}
            >
              Apply
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </PublicPageShell>
  );
}

function SearchFiltersPanel({
  genres,
  genresLoading,
  selectedGenres,
  status,
  sort,
  onGenresChange,
  onStatusChange,
  onSortChange,
  onClear,
  compact = false,
}: {
  genres: PublicGenre[];
  genresLoading: boolean;
  selectedGenres: string[];
  status: SearchPageSearch["status"];
  sort: SearchSortOption;
  onGenresChange: (genres: string[]) => void;
  onStatusChange: (status: SearchPageSearch["status"]) => void;
  onSortChange: (sort: SearchSortOption) => void;
  onClear: () => void;
  compact?: boolean;
}) {
  function toggleGenre(slug: string) {
    if (selectedGenres.includes(slug)) {
      onGenresChange(selectedGenres.filter((entry) => entry !== slug));
      return;
    }
    onGenresChange([...selectedGenres, slug]);
  }

  return (
    <div className={cn("space-y-6", compact && "space-y-5")}>
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-meta text-xs uppercase tracking-[0.16em] text-muted-foreground">
            Sort
          </h2>
          {!compact ? (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground transition hover:text-foreground"
            >
              <X className="size-3.5" />
              Clear
            </button>
          ) : null}
        </div>
        <div className="space-y-1.5">
          {SEARCH_SORT_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-sm text-foreground hover:bg-surface"
            >
              <input
                type="radio"
                name={compact ? "mobile-sort" : "desktop-sort"}
                checked={sort === option.value}
                onChange={() => onSortChange(option.value)}
                className="accent-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-3 font-meta text-xs uppercase tracking-[0.16em] text-muted-foreground">
          Status
        </h2>
        <div className="space-y-1.5">
          <label className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-surface">
            <input
              type="radio"
              name={compact ? "mobile-status" : "desktop-status"}
              checked={!status}
              onChange={() => onStatusChange(undefined)}
              className="accent-primary"
            />
            Any
          </label>
          {SEARCH_STATUS_OPTIONS.map((option) => (
            <label
              key={option.value}
              className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-surface"
            >
              <input
                type="radio"
                name={compact ? "mobile-status" : "desktop-status"}
                checked={status === option.value}
                onChange={() => onStatusChange(option.value)}
                className="accent-primary"
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>

      <div>
        <h2 className="mb-3 font-meta text-xs uppercase tracking-[0.16em] text-muted-foreground">
          Genres
        </h2>
        {genresLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-4 w-28 animate-pulse rounded bg-surface"
              />
            ))}
          </div>
        ) : genres.length === 0 ? (
          <p className="text-sm text-muted-foreground">No genres available.</p>
        ) : (
          <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
            {genres.map((genre) => {
              const checked = selectedGenres.includes(genre.slug);
              return (
                <label
                  key={genre.id}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-sm hover:bg-surface"
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleGenre(genre.slug)}
                    aria-label={`Filter by ${genre.name}`}
                  />
                  {genre.name}
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function PaginationLink({
  search,
  disabled,
  label,
  children,
}: {
  search: SearchPageSearch;
  disabled: boolean;
  label: string;
  children: ReactNode;
}) {
  if (disabled) {
    return (
      <span
        aria-disabled="true"
        className="inline-flex min-h-10 items-center rounded-md border border-border px-4 text-sm text-muted-foreground opacity-50"
      >
        {children}
      </span>
    );
  }

  return (
    <Link
      to="/search"
      search={search}
      aria-label={label}
      className="inline-flex min-h-10 items-center rounded-md border border-border bg-background px-4 text-sm text-foreground transition hover:bg-surface"
    >
      {children}
    </Link>
  );
}
