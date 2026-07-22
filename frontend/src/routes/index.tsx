import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Clock } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { MangaCard } from "@/components/MangaCard";
import { mangaList, genresIndex } from "@/lib/manga-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kanso — Calm manga reading" },
      {
        name: "description",
        content:
          "Browse a curated library of manga in a calm, distraction-free reader. Continue where you left off, track favorites, and discover new series.",
      },
      { property: "og:title", content: "Kanso — Calm manga reading" },
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: HomePage,
});

function HomePage() {
  const featured = mangaList[0];
  const continueReading = mangaList.filter(
    (m) => typeof m.progress === "number",
  );
  const trending = mangaList;
  const latest = [...mangaList].sort((a, b) =>
    a.latestChapter.date.localeCompare(b.latestChapter.date),
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />

      {/* Hero */}
      <section className="border-b border-border">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:px-8 lg:py-20">
          <div className="order-2 lg:order-1">
            <p className="font-meta text-xs uppercase tracking-[0.18em] text-accent">
              Featured this week
            </p>
            <h1 className="mt-4 font-display text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl">
              {featured.title}
            </h1>
            <p className="mt-2 font-meta text-sm text-muted-foreground">
              {featured.altTitle} · by {featured.author}
            </p>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground">
              {featured.synopsis}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {featured.genres.map((g) => (
                <span key={g} className="tag-chip">
                  {g}
                </span>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/manga/$slug/chapter/$chapterId"
                params={{ slug: featured.slug, chapterId: "1" }}
                className="inline-flex items-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-accent-foreground transition hover:opacity-90"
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
          </div>
          <div className="order-1 lg:order-2">
            <div className="relative mx-auto max-w-sm overflow-hidden rounded-lg border border-border bg-card shadow-soft lg:ml-auto">
              <img
                src={featured.cover}
                alt={featured.title}
                width={768}
                height={1024}
                className="aspect-[3/4] w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Continue reading */}
      {continueReading.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <SectionHeading
            title="Continue reading"
            hint="Pick up where you left off"
          />
          <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
            {continueReading.map((m) => (
              <MangaCard key={m.slug} manga={m} showProgress />
            ))}
          </div>
        </section>
      )}

      {/* Trending */}
      <section className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <SectionHeading
            title="Trending"
            hint="What readers are opening this week"
          />
          <div className="mt-6 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6">
            {trending.map((m) => (
              <MangaCard key={m.slug} manga={m} />
            ))}
          </div>
        </div>
      </section>

      {/* Latest updates */}
      <section className="border-t border-border bg-surface/60">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <SectionHeading title="Latest updates" />
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {latest.map((m) => (
              <Link
                key={m.slug}
                to="/manga/$slug"
                params={{ slug: m.slug }}
                className="group grid grid-cols-[64px_1fr_auto] items-center gap-4 rounded-md border border-border bg-background p-3 transition hover:border-accent/50"
              >
                <img
                  src={m.cover}
                  alt=""
                  width={128}
                  height={170}
                  loading="lazy"
                  className="h-20 w-16 rounded-sm object-cover"
                />
                <div className="min-w-0">
                  <h3 className="truncate font-display text-sm font-medium text-foreground group-hover:text-accent">
                    {m.title}
                  </h3>
                  <p className="mt-1 font-meta text-xs text-muted-foreground">
                    Chapter {m.latestChapter.number} · {m.latestChapter.title}
                  </p>
                </div>
                <span className="font-meta text-xs text-muted-foreground shrink-0 inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" strokeWidth={1.5} />
                  {m.latestChapter.date}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Genres */}
      <section className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <SectionHeading title="Discover by genre" />
          <div className="mt-6 flex flex-wrap gap-2">
            {genresIndex.map((g) => (
              <button
                key={g}
                type="button"
                className="tag-chip tag-chip-interactive"
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p className="font-meta">© 2026 Kanso · A minimalist manga reader</p>
          <div className="flex gap-6 font-meta">
            <a href="#" className="transition hover:text-foreground">
              About
            </a>
            <a href="#" className="transition hover:text-foreground">
              Terms
            </a>
            <a href="#" className="transition hover:text-foreground">
              Privacy
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function SectionHeading({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <div className="min-w-0">
        <h2 className="font-display text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {title}
        </h2>
        {hint && (
          <p className="mt-1 font-meta text-sm text-muted-foreground">{hint}</p>
        )}
      </div>
      <a
        href="#"
        className="hidden font-meta text-sm text-accent hover:underline sm:inline"
      >
        See all
      </a>
    </div>
  );
}
