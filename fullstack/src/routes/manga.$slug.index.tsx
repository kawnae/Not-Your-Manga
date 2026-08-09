import type { ReactNode } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { Bookmark, MessageSquareText, Star } from "lucide-react";

import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MangaCard } from "@/components/MangaCard";
import { CommentSection } from "@/components/community/CommentSection";
import { MangaTrackerPanel } from "@/components/tracker/MangaTrackerPanel";
import {
  getMangaDetail,
  getRelatedTitles,
} from "@/features/catalogue/catalogue.functions";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

export const Route = createFileRoute("/manga/$slug/")({
  staleTime: 60_000,
  loader: async ({ params }) => {
    const manga = await getMangaDetail({ data: { slug: params.slug } }).catch(
      () => null,
    );
    if (!manga) throw notFound();
    const related = await getRelatedTitles({
      data: { slug: params.slug, limit: 4 },
    }).catch(() => []);
    return { manga, related };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Manga not found — NotYourManga" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const manga = loaderData.manga;
    const canonical = toAbsolutePublicUrl(`/manga/${params.slug}`);
    const meta = [
      { title: `${manga.title} — NotYourManga` },
      { name: "description", content: manga.synopsis.slice(0, 155) },
      { property: "og:title", content: `${manga.title} — NotYourManga` },
      { property: "og:description", content: manga.synopsis.slice(0, 155) },
      { property: "og:type", content: "article" },
      { property: "og:url", content: canonical },
    ];
    if (manga.coverUrl)
      meta.push({ property: "og:image", content: manga.coverUrl });
    return { meta, links: [{ rel: "canonical", href: canonical }] };
  },
  component: MangaDetailPage,
});

const statusLabel: Record<string, string> = {
  ongoing: "Ongoing",
  completed: "Completed",
  hiatus: "Hiatus",
  cancelled: "Cancelled",
};

function MangaDetailPage() {
  const { manga, related } = Route.useLoaderData();

  return (
    <div className="flex min-h-screen flex-col bg-transparent text-foreground">
      <SiteHeader />
      <main
        id="main-content"
        className="mx-auto grid w-full max-w-7xl flex-1 gap-10 px-4 py-10 sm:px-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:px-8"
      >
        <aside className="space-y-5">
          <div className="overflow-hidden rounded-md border border-border bg-card">
            {manga.coverUrl ? (
              <img
                src={manga.coverUrl}
                alt={`${manga.title} cover`}
                width={768}
                height={1024}
                className="aspect-[3/4] w-full object-cover"
              />
            ) : (
              <div className="grid aspect-[3/4] place-items-center bg-surface px-4 text-center text-sm text-muted-foreground">
                Cover unavailable
              </div>
            )}
          </div>
          {manga.localId ? (
            <MangaTrackerPanel mangaId={manga.localId} slug={manga.slug} />
          ) : null}
          {manga.sourceUrl ? (
            <a
              href={manga.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="block text-center text-xs text-muted-foreground underline-offset-4 hover:underline"
            >
              Metadata source: {manga.source}
            </a>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              Legacy local metadata
            </p>
          )}
        </aside>

        <div className="min-w-0 space-y-9">
          {manga.stale ? (
            <p className="border-y border-border py-3 text-sm text-muted-foreground">
              Live catalogue metadata is unavailable. Showing the last locally
              saved details.
            </p>
          ) : null}
          <header>
            <p className="font-meta text-xs uppercase tracking-[0.18em] text-muted-foreground">
              {manga.mangaType}{" "}
              {manga.releaseYear ? `· ${manga.releaseYear}` : ""} ·{" "}
              {statusLabel[manga.seriesStatus] ?? manga.seriesStatus}
            </p>
            <h1 className="mt-3 font-display text-4xl font-semibold sm:text-5xl">
              {manga.title}
            </h1>
            {manga.alternativeTitles?.length ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {manga.alternativeTitles.join(" · ")}
              </p>
            ) : null}
            <p className="mt-4 text-sm text-muted-foreground">
              {manga.authors?.length
                ? `Story by ${manga.authors.join(", ")}`
                : "Author unknown"}
              {manga.artists?.length
                ? ` · Art by ${manga.artists.join(", ")}`
                : ""}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(manga.genres ?? []).map((genre) => (
                <span key={genre} className="tag-chip">
                  {genre}
                </span>
              ))}
            </div>
          </header>

          <section className="grid grid-cols-3 divide-x divide-border border-y border-border">
            <Stat
              icon={<Star className="size-4" />}
              label="NYM rating"
              value={manga.ratingCount ? manga.ratingAverage.toFixed(1) : "—"}
            />
            <Stat
              icon={<Bookmark className="size-4" />}
              label="Tracking"
              value={manga.trackedCount.toLocaleString()}
            />
            <Stat
              icon={<MessageSquareText className="size-4" />}
              label="Comments"
              value={manga.commentCount.toLocaleString()}
            />
          </section>

          <section>
            <h2 className="text-lg font-semibold">Synopsis</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-muted-foreground">
              {manga.synopsis || "No synopsis is currently available."}
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold">Information</h2>
            <dl className="mt-3 grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
              <Info label="Format" value={manga.mangaType} />
              <Info
                label="Status"
                value={statusLabel[manga.seriesStatus] ?? manga.seriesStatus}
              />
              <Info
                label="Chapters"
                value={
                  manga.totalChapters == null
                    ? "Unknown"
                    : String(manga.totalChapters)
                }
              />
              <Info
                label="Volumes"
                value={
                  manga.totalVolumes == null
                    ? "Unknown"
                    : String(manga.totalVolumes)
                }
              />
              <Info
                label="Authors"
                value={manga.authors?.join(", ") || "Unknown"}
              />
              <Info
                label="Artists"
                value={manga.artists?.join(", ") || "Unknown"}
              />
            </dl>
          </section>

          {manga.localId ? <CommentSection mangaId={manga.localId} /> : null}

          {related.length ? (
            <section>
              <h2 className="mb-5 text-lg font-semibold">Related titles</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {related.map((item) => (
                  <MangaCard
                    key={`${item.source}:${item.externalId ?? item.slug}`}
                    manga={item}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1 px-3 py-5 text-center">
      <span className="text-muted-foreground">{icon}</span>
      <strong className="text-lg">{value}</strong>
      <span className="font-meta text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right capitalize">{value}</dd>
    </div>
  );
}
