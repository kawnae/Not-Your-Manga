import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, BookOpen } from "lucide-react";

import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { BrandWordmark } from "@/components/BrandWordmark";
import { MangaCard } from "@/components/MangaCard";
import { listPublishedManga } from "@/features/catalogue/public-catalogue.functions";
import { publicCatalogueQueryKeys } from "@/features/catalogue/public-catalogue.query-keys";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "NotYourManga — Calm manga reading" },
      {
        name: "description",
        content:
          "Browse a curated library of manga in a calm, distraction-free reader. Continue where you left off, track favorites, and discover new series.",
      },
      { property: "og:title", content: "NotYourManga — Calm manga reading" },
      { property: "og:url", content: toAbsolutePublicUrl("/") },
    ],
    links: [{ rel: "canonical", href: toAbsolutePublicUrl("/") }],
  }),
  component: HomePage,
});

function HomePage() {
  const mangaQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.mangaList({ page: 1, pageSize: 24 }),
    queryFn: async () => {
      const result = await listPublishedManga({
        data: { page: 1, pageSize: 24 },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const items = mangaQuery.data?.items ?? [];
  const featured = items[0] ?? null;

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <SiteHeader />

      <main id="main-content" className="flex-1">
        <section className="border-b border-border">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:px-8 lg:py-20">
            <div className="order-2 lg:order-1">
              {mangaQuery.isLoading ? (
                <div className="space-y-4">
                  <div className="h-4 w-40 animate-pulse rounded bg-surface" />
                  <div className="h-12 w-3/4 animate-pulse rounded bg-surface" />
                  <div className="h-24 w-full animate-pulse rounded bg-surface" />
                </div>
              ) : featured ? (
                <>
                  <p className="font-meta text-xs uppercase tracking-[0.18em] text-secondary">
                    Featured
                  </p>
                  <h1 className="mt-4 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
                    {featured.title}
                  </h1>
                  <p className="mt-2 font-meta text-sm text-muted-foreground">
                    by {featured.author}
                  </p>
                  <div className="mt-6 flex flex-wrap gap-2">
                    {featured.genres.map((g) => (
                      <span key={g.id} className="tag-chip">
                        {g.name}
                      </span>
                    ))}
                  </div>
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link
                      to="/manga/$slug"
                      params={{ slug: featured.slug }}
                      className="inline-flex items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90"
                    >
                      <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                      Read now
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
                  <h1 className="mt-4 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
                    A calm place to read
                  </h1>
                  <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground">
                    The catalogue is empty right now. Published series will
                    appear here when administrators add them.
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

        {mangaQuery.isError ? (
          <div className="mx-auto max-w-7xl px-4 py-10 text-sm text-muted-foreground sm:px-6 lg:px-8">
            Could not load the catalogue. Please try again later.
          </div>
        ) : null}

        {items.length > 0 ? (
          <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="mb-6">
              <p className="font-meta text-xs uppercase tracking-[0.18em] text-muted-foreground">
                Catalogue
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold">
                Published titles
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {items.map((manga) => (
                <MangaCard key={manga.id} manga={manga} />
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <SiteFooter />
    </div>
  );
}
