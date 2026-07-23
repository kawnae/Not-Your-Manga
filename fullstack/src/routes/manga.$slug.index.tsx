import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  BookOpen,
  Bookmark,
  PlayCircle,
  Star,
  Eye,
  BookmarkPlus,
} from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { MangaCard } from "@/components/MangaCard";
import { getManga, relatedTo, buildChapters } from "@/lib/manga-data";

export const Route = createFileRoute("/manga/$slug/")({
  loader: ({ params }) => {
    const manga = getManga(params.slug);
    if (!manga) throw notFound();
    return { manga };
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
    return {
      meta: [
        { title: `${m.title} — NotYourManga` },
        { name: "description", content: m.synopsis.slice(0, 155) },
        { property: "og:title", content: `${m.title} — NotYourManga` },
        { property: "og:description", content: m.synopsis.slice(0, 155) },
        { property: "og:type", content: "article" },
        { property: "og:url", content: `/manga/${params.slug}` },
      ],
      links: [{ rel: "canonical", href: `/manga/${params.slug}` }],
    };
  },
  component: MangaDetailPage,
});

function MangaDetailPage() {
  const { manga } = Route.useLoaderData();
  const related = relatedTo(manga.slug);
  const chapters = buildChapters(Math.min(manga.chapters, 24));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-[300px_1fr]">
          {/* Cover column */}
          <aside className="space-y-4">
            <div className="overflow-hidden rounded-lg border border-border bg-card shadow-soft">
              <img
                src={manga.cover}
                alt={manga.title}
                width={768}
                height={1024}
                className="aspect-[3/4] w-full object-cover"
              />
            </div>
            <div className="space-y-2">
              <Link
                to="/manga/$slug/chapter/$chapterId"
                params={{ slug: manga.slug, chapterId: "1" }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground transition hover:opacity-90"
              >
                <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                Read now
              </Link>
              <Link
                to="/manga/$slug/chapter/$chapterId"
                params={{ slug: manga.slug, chapterId: "1" }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface"
              >
                <PlayCircle className="h-4 w-4" strokeWidth={1.75} />
                Start from Chapter 1
              </Link>
              <button
                type="button"
                className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-border bg-background px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-surface"
              >
                <BookmarkPlus className="h-4 w-4" strokeWidth={1.75} />
                Add to library
              </button>
            </div>
          </aside>

          {/* Info column */}
          <div className="min-w-0 space-y-8">
            <header className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 font-meta text-xs uppercase tracking-widest text-muted-foreground">
                <span>{manga.type}</span>
                <span aria-hidden>·</span>
                <span>{manga.year}</span>
                <span aria-hidden>·</span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2 py-0.5 text-[10px] normal-case tracking-normal">
                  <span
                    className={
                      "h-1.5 w-1.5 rounded-full " +
                      (manga.status === "Ongoing"
                        ? "bg-accent"
                        : manga.status === "Completed"
                          ? "bg-muted-foreground"
                          : "bg-destructive")
                    }
                  />
                  {manga.status}
                </span>
              </div>
              <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {manga.title}
              </h1>
              {manga.altTitle && (
                <p className="font-meta text-sm text-muted-foreground">
                  {manga.altTitle}
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                Story by <span className="text-foreground">{manga.author}</span>{" "}
                · Art by <span className="text-foreground">{manga.artist}</span>
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                {manga.genres.map((g: string) => (
                  <span key={g} className="tag-chip">
                    {g}
                  </span>
                ))}
              </div>
            </header>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border sm:grid-cols-4">
              <Stat
                icon={<Star className="h-4 w-4" strokeWidth={1.5} />}
                label="Rating"
                value={manga.rating.toFixed(1)}
              />
              <Stat
                icon={<Eye className="h-4 w-4" strokeWidth={1.5} />}
                label="Views"
                value={manga.views}
              />
              <Stat
                icon={<Bookmark className="h-4 w-4" strokeWidth={1.5} />}
                label="Bookmarks"
                value={manga.bookmarks}
              />
              <Stat
                icon={<BookOpen className="h-4 w-4" strokeWidth={1.5} />}
                label="Chapters"
                value={String(manga.chapters)}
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
                <Info label="Type" value={manga.type} />
                <Info label="Status" value={manga.status} />
                <Info label="Chapters" value={String(manga.chapters)} />
                <Info label="Published" value={String(manga.year)} />
                <Info label="Serialization" value={manga.serialization} />
                <Info label="Author" value={manga.author} />
                <Info label="Artist" value={manga.artist} />
                <Info label="Genres" value={manga.genres.join(", ")} />
              </dl>
            </section>

            {/* Chapters */}
            <section>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-4">
                <h2 className="font-display text-lg font-semibold text-foreground">
                  Chapters
                </h2>
                <p className="font-meta text-xs text-muted-foreground">
                  Showing {chapters.length} of {manga.chapters}
                </p>
              </div>
              <ul className="mt-3 divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
                {chapters.map((ch) => (
                  <li key={ch.number}>
                    <Link
                      to="/manga/$slug/chapter/$chapterId"
                      params={{
                        slug: manga.slug,
                        chapterId: String(ch.number),
                      }}
                      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 text-sm transition hover:bg-surface"
                    >
                      <span
                        className={
                          "h-2 w-2 rounded-full " +
                          (ch.read ? "bg-border" : "bg-accent")
                        }
                        aria-label={ch.read ? "Read" : "Unread"}
                      />
                      <span className="min-w-0 truncate">
                        <span className="font-meta text-muted-foreground">
                          Ch. {ch.number}
                        </span>{" "}
                        <span className="text-foreground">— {ch.title}</span>
                      </span>
                      <span className="font-meta text-xs text-muted-foreground">
                        {ch.date}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {/* Related */}
            <section>
              <h2 className="font-display text-lg font-semibold text-foreground">
                You might also like
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-6 sm:grid-cols-4">
                {related.map((m) => (
                  <MangaCard key={m.slug} manga={m} />
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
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
