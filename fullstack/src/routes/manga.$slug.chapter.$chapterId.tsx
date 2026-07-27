import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Settings2,
} from "lucide-react";
import { CommentSection } from "@/components/community/CommentSection";
import { useAuth } from "@/lib/auth";
import {
  getPublishedChapter,
  listPublishedChapters,
  upsertReadingProgress,
} from "@/features/catalogue/public-catalogue.functions";
import { publicCatalogueQueryKeys } from "@/features/catalogue/public-catalogue.query-keys";
import type {
  PublicChapterPage,
  PublicChapterSummary,
} from "@/features/catalogue/public-catalogue.types";

export const Route = createFileRoute("/manga/$slug/chapter/$chapterId")({
  loader: async ({ params }) => {
    const result = await getPublishedChapter({
      data: { slug: params.slug, chapterId: params.chapterId },
    });
    if (!result.ok) throw notFound();
    return { reader: result.data };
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
    const { manga, chapter } = loaderData.reader;
    return {
      meta: [
        {
          title: `${manga.title} · Chapter ${chapter.chapterNumber} — NotYourManga`,
        },
        {
          name: "description",
          content: `Read ${manga.title} chapter ${chapter.chapterNumber} on NotYourManga — a calm, distraction-free manga reader.`,
        },
        {
          property: "og:title",
          content: `${manga.title} · Chapter ${chapter.chapterNumber}`,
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
  const { reader } = Route.useLoaderData();
  const { manga, chapter, pages, previousChapterId, nextChapterId } = reader;
  const { user } = useAuth();

  const chaptersQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.chapters(manga.slug),
    queryFn: async () => {
      const result = await listPublishedChapters({
        data: { slug: manga.slug },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });
  const chapters = chaptersQuery.data ?? [];

  const progressMutation = useMutation({
    mutationFn: async (input: { pageNumber: number; completed: boolean }) =>
      upsertReadingProgress({
        data: {
          chapterId: chapter.id,
          lastPageNumber: input.pageNumber,
          completed: input.completed,
        },
      }),
  });

  const [progress, setProgress] = useState(0);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const lastSavedRef = useRef<{ page: number; completed: boolean } | null>(
    null,
  );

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

  useEffect(() => {
    if (!user || pages.length === 0) return;
    const currentPage = Math.min(
      pages.length,
      Math.max(1, Math.ceil(progress * pages.length)),
    );
    const completed = progress >= 0.98;
    const last = lastSavedRef.current;
    if (last && last.page === currentPage && last.completed === completed) {
      return;
    }
    const timer = window.setTimeout(() => {
      lastSavedRef.current = { page: currentPage, completed };
      progressMutation.mutate({ pageNumber: currentPage, completed });
    }, 800);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress, user, pages.length]);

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
              Chapter {chapter.chapterNumber}
              {chapter.title ? ` · ${chapter.title}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {chapters.length > 1 ? (
              <div className="relative hidden sm:block">
                <select
                  value={chapter.id}
                  onChange={(e) => {
                    window.location.href = `/manga/${manga.slug}/chapter/${e.target.value}`;
                  }}
                  className="h-9 rounded-md border border-border bg-background px-3 pr-8 text-xs text-foreground focus:outline-none focus:border-accent"
                  aria-label="Select chapter"
                >
                  {chapters.map((c: PublicChapterSummary) => (
                    <option key={c.id} value={c.id}>
                      Ch. {c.chapterNumber}
                      {c.title ? ` — ${c.title}` : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <button
              type="button"
              disabled
              title="Bookmarking is coming soon."
              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground opacity-60 transition hover:text-foreground"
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
        {pages.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-background p-10 text-center">
            <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
              No pages yet
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              This chapter doesn&apos;t have any pages published yet.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {pages.map((page: PublicChapterPage, i: number) => (
              <img
                key={page.id}
                src={page.url}
                alt={`Page ${page.pageNumber}`}
                loading={i < 2 ? "eager" : "lazy"}
                className="mx-auto block w-full max-w-full rounded-sm bg-black/20"
              />
            ))}
          </div>
        )}

        {/* End-of-chapter nav */}
        <div className="mt-10 rounded-md border border-border bg-background p-6 text-center">
          <p className="font-meta text-xs uppercase tracking-widest text-muted-foreground">
            End of chapter
          </p>
          <h2 className="mt-2 font-display text-lg font-semibold text-foreground">
            Chapter {chapter.chapterNumber}
            {chapter.title ? ` — ${chapter.title}` : ""}
          </h2>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {previousChapterId && (
              <Link
                to="/manga/$slug/chapter/$chapterId"
                params={{ slug: manga.slug, chapterId: previousChapterId }}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-background px-4 py-2 text-sm text-foreground transition hover:bg-surface"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />
                Previous
              </Link>
            )}
            {nextChapterId ? (
              <Link
                to="/manga/$slug/chapter/$chapterId"
                params={{ slug: manga.slug, chapterId: nextChapterId }}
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
          {previousChapterId ? (
            <Link
              to="/manga/$slug/chapter/$chapterId"
              params={{ slug: manga.slug, chapterId: previousChapterId }}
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
            Chapter {chapter.chapterNumber} · {Math.round(progress * 100)}%
          </p>
          {nextChapterId ? (
            <Link
              to="/manga/$slug/chapter/$chapterId"
              params={{ slug: manga.slug, chapterId: nextChapterId }}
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

      <div className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <CommentSection
          chapterId={chapter.id}
          collapsible
          title="Chapter comments"
        />
      </div>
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
