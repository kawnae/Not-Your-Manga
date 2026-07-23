import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Settings2,
} from "lucide-react";
import { getManga, buildChapters, readerPages } from "@/lib/manga-data";

export const Route = createFileRoute("/manga/$slug/chapter/$chapterId")({
  loader: ({ params }) => {
    const manga = getManga(params.slug);
    if (!manga) throw notFound();
    const chapterNumber = Number(params.chapterId);
    if (Number.isNaN(chapterNumber)) throw notFound();
    return { manga, chapterNumber };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Chapter not found — NotYourManga" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const { manga, chapterNumber } = loaderData;
    return {
      meta: [
        { title: `${manga.title} · Chapter ${chapterNumber} — NotYourManga` },
        {
          name: "description",
          content: `Read ${manga.title} chapter ${chapterNumber} on NotYourManga — a calm, distraction-free manga reader.`,
        },
        {
          property: "og:title",
          content: `${manga.title} · Chapter ${chapterNumber}`,
        },
        { property: "og:type", content: "article" },
        {
          property: "og:url",
          content: `/manga/${params.slug}/chapter/${params.chapterId}`,
        },
      ],
      links: [
        {
          rel: "canonical",
          href: `/manga/${params.slug}/chapter/${params.chapterId}`,
        },
      ],
    };
  },
  component: ReaderPage,
});

function ReaderPage() {
  const { manga, chapterNumber } = Route.useLoaderData();
  const chapters = buildChapters(manga.chapters);
  const current =
    chapters.find((c) => c.number === chapterNumber) ?? chapters[0];

  const prevChapter = chapterNumber > 1 ? chapterNumber - 1 : null;
  const nextChapter = chapterNumber < manga.chapters ? chapterNumber + 1 : null;

  const [progress, setProgress] = useState(0);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    let lastY = 0;
    function onScroll() {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      const pct =
        total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 0;
      setProgress(pct);
      const y = window.scrollY;
      if (y < 40) {
        setChromeVisible(true);
      } else if (y > lastY + 8) {
        setChromeVisible(false);
        setShowSettings(false);
      } else if (y < lastY - 8) {
        setChromeVisible(true);
      }
      lastY = y;
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <div className="reader-scope min-h-screen">
      {/* Top chrome */}
      <header
        className={
          "fixed inset-x-0 top-0 z-30 border-b border-border bg-background/85 backdrop-blur transition-transform duration-300 " +
          (chromeVisible ? "translate-y-0" : "-translate-y-full")
        }
      >
        <div className="mx-auto grid max-w-5xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <Link
            to="/manga/$slug"
            params={{ slug: manga.slug }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:text-foreground"
            aria-label="Back to manga"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
          </Link>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-medium text-foreground">
              {manga.title}
            </p>
            <p className="truncate font-meta text-xs text-muted-foreground">
              Chapter {current.number} · {current.title}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative hidden sm:block">
              <select
                value={chapterNumber}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  window.location.href = `/manga/${manga.slug}/chapter/${n}`;
                }}
                className="h-9 rounded-md border border-border bg-background px-3 pr-8 text-xs text-foreground focus:outline-none focus:border-accent"
                aria-label="Select chapter"
              >
                {chapters.map((c) => (
                  <option key={c.number} value={c.number}>
                    Ch. {c.number} — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:text-foreground"
              aria-label="Bookmark progress"
            >
              <Bookmark className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              aria-expanded={showSettings}
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition hover:text-foreground"
              aria-label="Reader settings"
            >
              <Settings2 className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>
        {/* Progress bar */}
        <div className="h-0.5 w-full bg-border">
          <div
            className="h-full bg-accent transition-[width] duration-150"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>

        {showSettings && (
          <div className="mx-auto max-w-5xl px-4 pb-4">
            <div className="rounded-md border border-border bg-background p-4 shadow-soft">
              <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
                Reader settings
              </p>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <SettingGroup
                  label="Direction"
                  options={["Vertical", "Single page"]}
                  active="Vertical"
                />
                <SettingGroup
                  label="Fit"
                  options={["Width", "Height"]}
                  active="Width"
                />
                <div>
                  <p className="font-meta text-xs text-muted-foreground">
                    Brightness
                  </p>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    defaultValue={90}
                    className="mt-2 w-full accent-[color:var(--accent)]"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Pages */}
      <main className="mx-auto max-w-3xl px-2 pb-32 pt-20 sm:px-4 sm:pt-24">
        <div className="space-y-3">
          {readerPages.map((src, i) => (
            <img
              key={i}
              src={src}
              alt={`Page ${i + 1}`}
              width={800}
              height={1200}
              loading={i < 2 ? "eager" : "lazy"}
              className="mx-auto block w-full max-w-full rounded-sm bg-black/20"
            />
          ))}
        </div>

        {/* End-of-chapter nav */}
        <div className="mt-10 rounded-md border border-border bg-background p-6 text-center">
          <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
            End of chapter
          </p>
          <h2 className="mt-2 font-display text-lg font-semibold text-foreground">
            Chapter {current.number} — {current.title}
          </h2>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {prevChapter && (
              <Link
                to="/manga/$slug/chapter/$chapterId"
                params={{ slug: manga.slug, chapterId: String(prevChapter) }}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2 text-sm text-foreground transition hover:bg-surface"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                Previous
              </Link>
            )}
            {nextChapter ? (
              <Link
                to="/manga/$slug/chapter/$chapterId"
                params={{ slug: manga.slug, chapterId: String(nextChapter) }}
                className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90"
              >
                Next chapter
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            ) : (
              <span className="inline-flex items-center rounded-md border border-border px-4 py-2 text-sm text-muted-foreground">
                You're all caught up
              </span>
            )}
          </div>
        </div>
      </main>

      {/* Bottom chrome */}
      <nav
        className={
          "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/85 backdrop-blur transition-transform duration-300 " +
          (chromeVisible ? "translate-y-0" : "translate-y-full")
        }
      >
        <div className="mx-auto grid max-w-5xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          {prevChapter ? (
            <Link
              to="/manga/$slug/chapter/$chapterId"
              params={{ slug: manga.slug, chapterId: String(prevChapter) }}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-foreground transition hover:bg-surface"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
              Prev
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground opacity-50">
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
              Prev
            </span>
          )}
          <p className="truncate text-center font-meta text-xs text-muted-foreground">
            Chapter {current.number} · {Math.round(progress * 100)}%
          </p>
          {nextChapter ? (
            <Link
              to="/manga/$slug/chapter/$chapterId"
              params={{ slug: manga.slug, chapterId: String(nextChapter) }}
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90"
            >
              Next
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground opacity-50">
              Next
              <ChevronRight className="h-4 w-4" strokeWidth={1.5} />
            </span>
          )}
        </div>
      </nav>
    </div>
  );
}

function SettingGroup({
  label,
  options,
  active,
}: {
  label: string;
  options: string[];
  active: string;
}) {
  return (
    <div>
      <p className="font-meta text-xs text-muted-foreground">{label}</p>
      <div className="mt-2 inline-flex rounded-md border border-border bg-background p-0.5">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            className={
              "rounded px-3 py-1 text-xs transition " +
              (o === active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:text-foreground")
            }
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
