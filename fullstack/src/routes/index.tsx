import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ListPlus } from "lucide-react";

import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { BrandWordmark } from "@/components/BrandWordmark";
import { MangaCard } from "@/components/MangaCard";
import { getTrendingManga } from "@/features/catalogue/catalogue.functions";
import type { CatalogueListResult } from "@/features/catalogue/catalogue.types";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

export const Route = createFileRoute("/")({
  staleTime: 30_000,
  loader: async (): Promise<{
    catalogue: CatalogueListResult | null;
  }> => {
    try {
      return {
        catalogue: await getTrendingManga({ data: { page: 1, pageSize: 24 } }),
      };
    } catch {
      return { catalogue: null };
    }
  },
  head: () => ({
    meta: [
      { title: "NotYourManga — Discover, track and discuss manga" },
      {
        name: "description",
        content:
          "Discover manga, manhwa and manhua, organise your list, track chapter and volume progress, rate titles and join the discussion.",
      },
      {
        property: "og:title",
        content: "NotYourManga — Discover and track manga",
      },
      { property: "og:url", content: toAbsolutePublicUrl("/") },
    ],
    links: [{ rel: "canonical", href: toAbsolutePublicUrl("/") }],
  }),
  component: HomePage,
});

function HomePage() {
  const { catalogue } = Route.useLoaderData();
  const items = catalogue?.items ?? [];
  const featured = items[0] ?? null;

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        <section className="border-b border-border">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:px-8 lg:py-20">
            <div className="order-2 lg:order-1">
              {featured ? (
                <>
                  <p className="font-meta text-xs uppercase tracking-[0.18em] text-secondary">
                    Featured
                  </p>
                  <h1 className="mt-4 font-display text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
                    {featured.title}
                  </h1>
                  <p className="mt-2 font-meta text-sm text-muted-foreground">
                    by {featured.authors?.[0] ?? "Unknown author"}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2">
                    {(featured.genres ?? []).map((genre) => (
                      <span key={genre} className="tag-chip">
                        {genre}
                      </span>
                    ))}
                  </div>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link
                      to="/manga/$slug"
                      params={{ slug: featured.slug }}
                      className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                    >
                      <ListPlus className="h-4 w-4" strokeWidth={1.75} />
                      View and track
                    </Link>
                    <Link
                      to="/manga/$slug"
                      params={{ slug: featured.slug }}
                      className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface"
                    >
                      View details
                      <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <BrandWordmark className="text-xl text-secondary" />
                  <h1 className="mt-4 font-display text-4xl font-semibold leading-tight text-foreground sm:text-5xl">
                    Your next favourite title starts here
                  </h1>
                  <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground">
                    Discover manga, manhwa and manhua, then keep every status,
                    chapter and volume exactly where you want it.
                  </p>
                </>
              )}
            </div>
            <div className="order-1 lg:order-2">
              {featured?.coverUrl ? (
                <div className="overflow-hidden rounded-md border border-border bg-surface">
                  <img
                    src={featured.coverUrl}
                    alt={featured.title}
                    className="aspect-[3/4] w-full object-cover"
                  />
                </div>
              ) : (
                <div className="aspect-[3/4] w-full rounded-md border border-border bg-[radial-gradient(circle_at_20%_20%,color-mix(in_oklab,var(--accent)_25%,transparent),transparent_45%),linear-gradient(160deg,var(--surface),var(--background))]" />
              )}
            </div>
          </div>
        </section>

        {catalogue === null ? (
          <div className="mx-auto max-w-7xl px-4 py-10 text-sm text-muted-foreground sm:px-6 lg:px-8">
            Could not load the catalogue. Please try again later.
          </div>
        ) : null}

        {items.length > 0 ? (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="mb-6">
              <p className="font-meta text-xs uppercase tracking-[0.18em] text-muted-foreground">
                Discover
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold">
                Trending titles
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {items.map((manga) => (
                <MangaCard
                  key={`${manga.source}:${manga.externalId ?? manga.slug}`}
                  manga={manga}
                />
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </div>
  );
}
