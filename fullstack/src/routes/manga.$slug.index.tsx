import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, Bookmark, PlayCircle, Star } from "lucide-react";
import { MangaBookmarkButton } from "@/components/MangaBookmarkButton";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MangaCard } from "@/components/MangaCard";
import { CommentSection } from "@/components/community/CommentSection";
import {
  getLatestMangaReadingProgress,
  getPublishedManga,
  getRelatedManga,
  listPublishedChapters,
} from "@/features/catalogue/public-catalogue.functions";
import { publicCatalogueQueryKeys } from "@/features/catalogue/public-catalogue.query-keys";
import type {
  PublicChapterSummary,
  PublicGenre,
  PublicMangaCard,
} from "@/features/catalogue/public-catalogue.types";
import { continueReadingLabel } from "@/features/library/reading-progress.position";
import { useAuth } from "@/lib/auth";
import { toAbsolutePublicUrl } from "@/lib/seo/public-url";

export const Route = createFileRoute("/manga/$slug/")({
  loader: async ({ params }) => {
    const mangaResult = await getPublishedManga({
      data: { slug: params.slug },
    });
    if (!mangaResult.ok) throw notFound();
    const manga = mangaResult.data;

    const [chaptersResult, relatedResult] = await Promise.all([
      listPublishedChapters({ data: { slug: params.slug } }),
      getRelatedManga({ data: { slug: params.slug } }),
    ]);

    return {
      manga,
      chapters: chaptersResult.ok ? chaptersResult.data : [],
      related: relatedResult.ok ? relatedResult.data : [],
    };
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
    const m = loaderData.manga;
    const canonical = toAbsolutePublicUrl(`/manga/${params.slug}`);
    const meta = [
      { title: `${m.title} — NotYourManga` },
      { name: "description", content: m.synopsis.slice(0, 155) },
      { property: "og:title", content: `${m.title} — NotYourManga` },
      { property: "og:description", content: m.synopsis.slice(0, 155) },
      { property: "og:type", content: "article" },
      { property: "og:url", content: canonical },
    ];
    if (m.coverUrl) {
      meta.push({
        property: "og:image",
        content: toAbsolutePublicUrl(m.coverUrl),
      });
    }
    return {
      meta,
      links: [{ rel: "canonical", href: canonical }],
    };
  },
  component: MangaDetailPage,
});

const seriesStatusLabel: Record<string, string> = {
  ongoing: "Ongoing",
  completed: "Completed",
  hiatus: "Hiatus",
  cancelled: "Cancelled",
};

const mangaTypeLabel: Record<string, string> = {
  manga: "Manga",
  manhwa: "Manhwa",
  manhua: "Manhua",
};

function MangaDetailPage() {
  const { manga, chapters, related } = Route.useLoaderData();
  const { user } = useAuth();

  const progressQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.mangaProgress(user?.id ?? "", manga.id),
    enabled: Boolean(user),
    queryFn: async () => {
      const result = await getLatestMangaReadingProgress({
        data: { mangaId: manga.id },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const latestChapter = chapters[0] ?? null;
  const firstChapter = chapters[chapters.length - 1] ?? null;
  const continueProgress = progressQuery.data ?? null;
  const continueChapter =
    continueProgress &&
    chapters.some((chapter) => chapter.id === continueProgress.chapterId)
      ? continueProgress
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader />

      <div className="mx-auto max-w-7xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <main
          id="main-content"
          className="grid gap-10 lg:grid-cols-[300px_1fr]"
        >
          {/* Cover column */}
          <aside className="space-y-4">
            <div className="overflow-hidden rounded-lg border border-border bg-card shadow-soft">
              {manga.coverUrl ? (
                <img
                  src={manga.coverUrl}
                  alt={manga.title}
                  width={768}
                  height={1024}
                  className="aspect-[3/4] w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[3/4] w-full items-center justify-center bg-[linear-gradient(160deg,hsl(var(--surface)),hsl(var(--background)))] px-3 text-center font-meta text-xs text-muted-foreground">
                  No cover
                </div>
              )}
            </div>
            <div className="space-y-2">
              {continueChapter ? (
                <Link
                  to="/manga/$slug/chapter/$chapterId"
                  params={{
                    slug: manga.slug,
                    chapterId: continueChapter.chapterId,
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground transition hover:opacity-90"
                >
                  <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                  {continueReadingLabel(continueChapter.chapterNumber)}
                </Link>
              ) : latestChapter ? (
                <Link
                  to="/manga/$slug/chapter/$chapterId"
                  params={{ slug: manga.slug, chapterId: latestChapter.id }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground transition hover:opacity-90"
                >
                  <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                  Read now
                </Link>
              ) : null}
              {firstChapter && firstChapter.id !== latestChapter?.id ? (
                <Link
                  to="/manga/$slug/chapter/$chapterId"
                  params={{ slug: manga.slug, chapterId: firstChapter.id }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface"
                >
                  <PlayCircle className="h-4 w-4" strokeWidth={1.75} />
                  Start from Chapter {firstChapter.chapterNumber}
                </Link>
              ) : null}
              {!latestChapter ? (
                <p className="rounded-md border border-dashed border-border px-4 py-2.5 text-center text-sm text-muted-foreground">
                  No chapters published yet
                </p>
              ) : null}
              <MangaBookmarkButton mangaId={manga.id} mangaSlug={manga.slug} />
            </div>
          </aside>

          {/* Info column */}
          <div className="min-w-0 space-y-8">
            <header className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 font-meta text-xs uppercase tracking-widest text-muted-foreground">
                <span>
                  {mangaTypeLabel[manga.mangaType] ?? manga.mangaType}
                </span>
                {manga.releaseYear ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{manga.releaseYear}</span>
                  </>
                ) : null}
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[10px] normal-case tracking-normal">
                  <span
                    className={
                      "h-1.5 w-1.5 rounded-full " +
                      (manga.seriesStatus === "ongoing"
                        ? "bg-accent"
                        : manga.seriesStatus === "completed"
                          ? "bg-muted-foreground"
                          : "bg-destructive")
                    }
                  />
                  {seriesStatusLabel[manga.seriesStatus] ?? manga.seriesStatus}
                </span>
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {manga.title}
              </h1>
              {manga.alternativeTitles.length > 0 && (
                <p className="font-meta text-sm text-muted-foreground">
                  {manga.alternativeTitles.join(" · ")}
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                Story by <span className="text-foreground">{manga.author}</span>
                {manga.artist ? (
                  <>
                    {" "}
                    · Art by{" "}
                    <span className="text-foreground">{manga.artist}</span>
                  </>
                ) : null}
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                {manga.genres.map((g: PublicGenre) => (
                  <span key={g.id} className="tag-chip">
                    {g.name}
                  </span>
                ))}
              </div>
            </header>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-3">
              <Stat
                icon={<Star className="h-4 w-4" strokeWidth={1.5} />}
                label="Rating"
                value={
                  manga.ratingAverage != null
                    ? manga.ratingAverage.toFixed(1)
                    : "—"
                }
              />
              <Stat
                icon={<Bookmark className="h-4 w-4" strokeWidth={1.5} />}
                label="Bookmarks"
                value={manga.bookmarkCount.toLocaleString()}
              />
              <Stat
                icon={<BookOpen className="h-4 w-4" strokeWidth={1.5} />}
                label="Chapters"
                value={String(manga.publishedChapterCount)}
              />
            </div>

            {/* Synopsis */}
            <section>
              <h2 className="font-display text-lg font-semibold text-foreground">
                Synopsis
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {manga.synopsis}
              </p>
            </section>

            {/* Information */}
            <section>
              <h2 className="font-display text-lg font-semibold text-foreground">
                Information
              </h2>
              <dl className="mt-3 grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                <Info
                  label="Type"
                  value={mangaTypeLabel[manga.mangaType] ?? manga.mangaType}
                />
                <Info
                  label="Status"
                  value={
                    seriesStatusLabel[manga.seriesStatus] ?? manga.seriesStatus
                  }
                />
                <Info
                  label="Chapters"
                  value={String(manga.publishedChapterCount)}
                />
                <Info
                  label="Published"
                  value={manga.releaseYear ? String(manga.releaseYear) : "—"}
                />
                <Info
                  label="Serialization"
                  value={manga.serialization ?? "—"}
                />
                <Info label="Author" value={manga.author} />
                <Info label="Artist" value={manga.artist ?? "—"} />
                <Info
                  label="Genres"
                  value={
                    manga.genres.length > 0
                      ? manga.genres.map((g) => g.name).join(", ")
                      : "—"
                  }
                />
              </dl>
            </section>

            {/* Chapters */}
            <section>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4">
                <h2 className="font-display text-lg font-semibold text-foreground">
                  Chapters
                </h2>
                <p className="font-meta text-xs text-muted-foreground">
                  {chapters.length} published
                </p>
              </div>
              {chapters.length === 0 ? (
                <p className="mt-3 rounded-md border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">
                  No chapters have been published yet.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                  {chapters.map((ch: PublicChapterSummary) => (
                    <li key={ch.id}>
                      <Link
                        to="/manga/$slug/chapter/$chapterId"
                        params={{
                          slug: manga.slug,
                          chapterId: ch.id,
                        }}
                        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-sm transition hover:bg-surface"
                      >
                        <span
                          className="h-2 w-2 rounded-full bg-accent"
                          aria-hidden
                        />
                        <span className="min-w-0 truncate">
                          <span className="font-meta text-muted-foreground">
                            Ch. {ch.chapterNumber}
                          </span>
                          {ch.title ? (
                            <span className="text-foreground">
                              {" "}
                              — {ch.title}
                            </span>
                          ) : null}
                        </span>
                        <span className="font-meta text-xs text-muted-foreground">
                          {ch.publishedAt
                            ? new Date(ch.publishedAt).toLocaleDateString()
                            : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <CommentSection mangaId={manga.id} />

            {/* Related */}
            {related.length > 0 ? (
              <section>
                <h2 className="font-display text-lg font-semibold text-foreground">
                  You might also like
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-6 sm:grid-cols-4">
                  {related.map((m: PublicMangaCard) => (
                    <MangaCard key={m.slug} manga={m} />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="bg-card px-4 py-3">
      <div className="flex items-center gap-2 text-muted-foreground">
        {icon}
        <span className="font-meta text-xs uppercase tracking-widest">
          {label}
        </span>
      </div>
      <p className="mt-1 font-display text-lg font-semibold text-foreground">
        {value}
      </p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 border-b border-border py-2">
      <dt className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
        {label}
      </dt>
      <dd className="text-foreground">{value}</dd>
    </div>
  );
}
