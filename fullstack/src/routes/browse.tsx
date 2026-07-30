import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { MangaCard } from "@/components/MangaCard";
import { PublicPageShell } from "@/components/PublicPageShell";
import { listPublishedManga } from "@/features/catalogue/public-catalogue.functions";
import { publicCatalogueQueryKeys } from "@/features/catalogue/public-catalogue.query-keys";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

const browseSearchSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

const PAGE_SIZE = 24;

export const Route = createFileRoute("/browse")({
  validateSearch: (search: Record<string, unknown>) =>
    browseSearchSchema.parse(search),
  head: () => ({
    meta: [
      { title: "Browse all — NotYourManga" },
      {
        name: "description",
        content: "Browse every published manga in the NotYourManga catalogue.",
      },
      { property: "og:title", content: "Browse all — NotYourManga" },
      { property: "og:url", content: toAbsolutePublicUrl("/browse") },
    ],
    links: [{ rel: "canonical", href: toAbsolutePublicUrl("/browse") }],
  }),
  component: BrowsePage,
});

function BrowsePage() {
  const { page } = Route.useSearch();
  const mangaQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.mangaList({
      page,
      pageSize: PAGE_SIZE,
      sort: "title",
    }),
    queryFn: async () => {
      const result = await listPublishedManga({
        data: { page, pageSize: PAGE_SIZE, sort: "title" },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const totalPages = mangaQuery.data
    ? Math.max(1, Math.ceil(mangaQuery.data.total / PAGE_SIZE))
    : 1;
  const safePage = Math.min(page, totalPages);

  return (
    <PublicPageShell>
      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8"
      >
        <div className="mb-8">
          <p className="font-meta text-xs uppercase tracking-[0.18em] text-muted-foreground">
            Catalogue
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight text-foreground">
            Browse all
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Every published title in the NotYourManga catalogue.
          </p>
        </div>

        {mangaQuery.isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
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
              Could not load the catalogue. Please try again later.
            </p>
          </div>
        ) : mangaQuery.data && mangaQuery.data.items.length === 0 ? (
          <div className="rounded-md border border-border bg-card p-8 text-center">
            <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
              No published titles yet
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Published manga will appear here when they are added to the
              catalogue.
            </p>
            <Link
              to="/"
              className="mt-4 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              Back to home
            </Link>
          </div>
        ) : mangaQuery.data ? (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {mangaQuery.data.items.map((manga) => (
                <MangaCard key={manga.id} manga={manga} />
              ))}
            </div>

            {totalPages > 1 ? (
              <nav
                aria-label="Browse pagination"
                className="mt-10 flex items-center justify-center gap-3"
              >
                <PaginationLink
                  page={safePage - 1}
                  disabled={safePage <= 1}
                  label="Previous page"
                >
                  Previous
                </PaginationLink>
                <span className="font-meta text-sm text-muted-foreground">
                  Page {safePage} of {totalPages}
                </span>
                <PaginationLink
                  page={safePage + 1}
                  disabled={safePage >= totalPages}
                  label="Next page"
                >
                  Next
                </PaginationLink>
              </nav>
            ) : null}
          </>
        ) : null}
      </main>
    </PublicPageShell>
  );
}

function PaginationLink({
  page,
  disabled,
  label,
  children,
}: {
  page: number;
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
      to="/browse"
      search={{ page }}
      aria-label={label}
      className="inline-flex min-h-10 items-center rounded-md border border-border bg-background px-4 text-sm text-foreground transition hover:bg-surface"
    >
      {children}
    </Link>
  );
}
