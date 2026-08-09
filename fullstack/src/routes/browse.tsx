import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { z } from "zod";

import { MangaCard } from "@/components/MangaCard";
import { PublicPageShell } from "@/components/PublicPageShell";
import { browseManga } from "@/features/catalogue/catalogue.functions";
import type { CatalogueListResult } from "@/features/catalogue/catalogue.types";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

const browseSearchSchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

const PAGE_SIZE = 24;

export const Route = createFileRoute("/browse")({
  validateSearch: (search: Record<string, unknown>) =>
    browseSearchSchema.parse(search),
  staleTime: 30_000,
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({
    deps,
  }): Promise<{
    catalogue: CatalogueListResult | null;
  }> => {
    try {
      return {
        catalogue: await browseManga({
          data: { page: deps.page, pageSize: PAGE_SIZE, sort: "title_asc" },
        }),
      };
    } catch {
      return { catalogue: null };
    }
  },
  head: () => ({
    meta: [
      { title: "Browse all — NotYourManga" },
      {
        name: "description",
        content:
          "Browse and discover manga, manhwa and manhua to track on NotYourManga.",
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
  const { catalogue } = Route.useLoaderData();

  const totalPages = catalogue
    ? Math.max(
        1,
        Math.ceil((catalogue.total ?? catalogue.items.length) / PAGE_SIZE),
      )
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
          <h1 className="mt-2 font-display text-3xl font-semibold text-foreground">
            Browse all
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Explore provider-backed metadata and add titles to your personal
            tracker.
          </p>
        </div>

        {catalogue === null ? (
          <div className="rounded-md border border-border bg-card p-8 text-center">
            <p className="text-sm text-muted-foreground">
              Could not load the catalogue. Please try again later.
            </p>
          </div>
        ) : catalogue && catalogue.items.length === 0 ? (
          <div className="rounded-md border border-border bg-card p-8 text-center">
            <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
              No titles found
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Try another page or search for a title, author or genre.
            </p>
            <Link
              to="/"
              className="mt-4 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
            >
              Back to home
            </Link>
          </div>
        ) : catalogue ? (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {catalogue.items.map((manga) => (
                <MangaCard
                  key={`${manga.source}:${manga.externalId ?? manga.slug}`}
                  manga={manga}
                />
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
