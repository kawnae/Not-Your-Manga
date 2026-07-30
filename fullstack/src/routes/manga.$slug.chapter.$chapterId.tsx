import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { MangaBookmarkButton } from "@/components/MangaBookmarkButton";
import { CommentSection } from "@/components/community/CommentSection";
import { useAuth } from "@/lib/auth";
import { NOINDEX_ROBOTS, toAbsolutePublicUrl } from "@/lib/seo/public-url";
import {
  getChapterReadingProgress,
  getPublishedChapter,
  listPublishedChapters,
  upsertReadingProgress,
} from "@/features/catalogue/public-catalogue.functions";
import {
  keysInvalidatedByReadingProgress,
  publicCatalogueQueryKeys,
} from "@/features/catalogue/public-catalogue.query-keys";
import type {
  PublicChapterPage,
  PublicChapterSummary,
} from "@/features/catalogue/public-catalogue.types";
import {
  assertCatalogueOk,
  calculateRestoreScrollTop,
  clampSavedProgressToPages,
  isReadingPositionComplete,
  resolvePositionFromPageLayouts,
  shouldAttemptSave,
  type PageLayoutRect,
  type SavedProgressSnapshot,
} from "@/features/library/reading-progress.position";

const READER_HEADER_HEIGHT = 72;
const SAVE_DEBOUNCE_MS = 700;
const LAYOUT_SETTLE_MS = 120;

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
          { name: "robots", content: NOINDEX_ROBOTS },
        ],
      };
    }
    const { manga, chapter } = loaderData.reader;
    const canonical = toAbsolutePublicUrl(
      `/manga/${params.slug}/chapter/${params.chapterId}`,
    );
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
          content: canonical,
        },
        { name: "robots", content: NOINDEX_ROBOTS },
      ],
      links: [
        {
          rel: "canonical",
          href: canonical,
        },
      ],
    };
  },
  component: ReaderPage,
});

function measurePageLayouts(
  pageElements: Map<string, HTMLElement>,
  pages: PublicChapterPage[],
  scrollY: number,
): PageLayoutRect[] {
  const layouts: PageLayoutRect[] = [];
  for (const page of pages) {
    const el = pageElements.get(page.id);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    layouts.push({
      pageNumber: page.pageNumber,
      top: scrollY + rect.top,
      height: Math.max(rect.height, 1),
    });
  }
  return layouts;
}

function ReaderPage() {
  const { reader } = Route.useLoaderData();
  const { manga, chapter, pages, previousChapterId, nextChapterId } = reader;
  const { user } = useAuth();
  const queryClient = useQueryClient();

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

  const savedProgressQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.chapterProgress(
      user?.id ?? "",
      chapter.id,
    ),
    enabled: Boolean(user),
    queryFn: async () => {
      const result = await getChapterReadingProgress({
        data: { chapterId: chapter.id },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
  });

  const progressMutation = useMutation({
    mutationFn: async (input: SavedProgressSnapshot) => {
      const result = await upsertReadingProgress({
        data: {
          chapterId: chapter.id,
          lastPageNumber: input.pageNumber,
          pageOffsetRatio: input.pageOffsetRatio,
          completed: input.completed,
        },
      });
      return assertCatalogueOk(result);
    },
    onSuccess: async () => {
      const invalidation = keysInvalidatedByReadingProgress();
      if (invalidation.library && user) {
        await queryClient.invalidateQueries({
          queryKey: publicCatalogueQueryKeys.library(user.id),
        });
      }
      if (invalidation.chapterProgress && user) {
        await queryClient.invalidateQueries({
          queryKey: publicCatalogueQueryKeys.chapterProgress(
            user.id,
            chapter.id,
          ),
        });
      }
      if (invalidation.mangaProgress && user) {
        await queryClient.invalidateQueries({
          queryKey: publicCatalogueQueryKeys.mangaProgress(user.id, manga.id),
        });
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Could not save reading progress.");
    },
  });

  const [progress, setProgress] = useState(0);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  const pageElementsRef = useRef(new Map<string, HTMLElement>());
  const lastSavedRef = useRef<SavedProgressSnapshot | null>(null);
  const latestPositionRef = useRef<SavedProgressSnapshot | null>(null);
  const restorationDoneRef = useRef(false);
  const restoreAttemptedRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const lastScrollYRef = useRef(0);
  const progressMutationRef = useRef(progressMutation);
  progressMutationRef.current = progressMutation;

  const setPageElement = useCallback(
    (pageId: string, element: HTMLElement | null) => {
      if (element) {
        pageElementsRef.current.set(pageId, element);
      } else {
        pageElementsRef.current.delete(pageId);
      }
    },
    [],
  );

  const readCurrentPosition = useCallback((): SavedProgressSnapshot | null => {
    if (pages.length === 0) return null;
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const layouts = measurePageLayouts(pageElementsRef.current, pages, scrollY);
    if (layouts.length === 0) return null;
    const resolved = resolvePositionFromPageLayouts(
      layouts,
      scrollY,
      window.innerHeight,
      READER_HEADER_HEIGHT,
    );
    const completed = isReadingPositionComplete(
      resolved.pageNumber,
      resolved.pageOffsetRatio,
      pages.length,
    );
    return {
      pageNumber: resolved.pageNumber,
      pageOffsetRatio: resolved.pageOffsetRatio,
      completed,
    };
  }, [pages]);

  const scheduleSave = useCallback(
    (position: SavedProgressSnapshot, immediate = false) => {
      if (!user) return;
      if (
        !shouldAttemptSave({
          restorationDone: restorationDoneRef.current,
          next: position,
          lastSaved: lastSavedRef.current,
        })
      ) {
        return;
      }

      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }

      const run = () => {
        saveTimerRef.current = null;
        if (
          !shouldAttemptSave({
            restorationDone: restorationDoneRef.current,
            next: position,
            lastSaved: lastSavedRef.current,
          })
        ) {
          return;
        }
        progressMutationRef.current.mutate(position, {
          onSuccess: (data) => {
            lastSavedRef.current = {
              pageNumber: data.lastPageNumber,
              pageOffsetRatio: data.pageOffsetRatio,
              completed: data.completed,
            };
          },
        });
      };

      if (immediate) {
        run();
      } else {
        saveTimerRef.current = window.setTimeout(run, SAVE_DEBOUNCE_MS);
      }
    },
    [user],
  );

  const flushSave = useCallback(() => {
    if (!user) return;
    const position = latestPositionRef.current ?? readCurrentPosition();
    if (!position) return;
    if (
      !shouldAttemptSave({
        restorationDone: restorationDoneRef.current,
        next: position,
        lastSaved: lastSavedRef.current,
      })
    ) {
      return;
    }
    if (saveTimerRef.current != null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    // Fire-and-forget flush; only mark saved after ok:true via mutate onSuccess.
    progressMutationRef.current.mutate(position, {
      onSuccess: (data) => {
        lastSavedRef.current = {
          pageNumber: data.lastPageNumber,
          pageOffsetRatio: data.pageOffsetRatio,
          completed: data.completed,
        };
      },
    });
  }, [readCurrentPosition, user]);

  // Reset restoration state when the chapter changes.
  useEffect(() => {
    restorationDoneRef.current = false;
    restoreAttemptedRef.current = false;
    lastSavedRef.current = null;
    latestPositionRef.current = null;
    setProgress(0);
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [chapter.id]);

  // Unsigned / no-pages / loaded-with-no-progress → allow tracking immediately.
  useEffect(() => {
    if (!user) {
      restorationDoneRef.current = true;
      return;
    }
    if (pages.length === 0) {
      restorationDoneRef.current = true;
      return;
    }
    if (savedProgressQuery.isFetched && !savedProgressQuery.data) {
      restorationDoneRef.current = true;
    }
  }, [
    user,
    pages.length,
    savedProgressQuery.isFetched,
    savedProgressQuery.data,
  ]);

  // Restore saved within-page position once layout is stable.
  useLayoutEffect(() => {
    if (!user || pages.length === 0) return;
    if (!savedProgressQuery.isFetched) return;
    if (restoreAttemptedRef.current) return;

    const saved = savedProgressQuery.data;
    if (!saved) return;

    restoreAttemptedRef.current = true;

    const livePageNumbers = pages.map((page) => page.pageNumber);
    const clamped = clampSavedProgressToPages(
      saved.lastPageNumber,
      saved.pageOffsetRatio,
      livePageNumbers,
    );

    lastSavedRef.current = {
      pageNumber: clamped.pageNumber,
      pageOffsetRatio: clamped.pageOffsetRatio,
      completed: saved.completed,
    };

    let cancelled = false;
    let attempts = 0;

    const tryRestore = () => {
      if (cancelled) return;
      attempts += 1;
      const targetPage = pages.find(
        (page) => page.pageNumber === clamped.pageNumber,
      );
      const el = targetPage
        ? pageElementsRef.current.get(targetPage.id)
        : undefined;

      if (!el || el.getBoundingClientRect().height < 8) {
        if (attempts < 40) {
          window.setTimeout(tryRestore, LAYOUT_SETTLE_MS);
          return;
        }
        restorationDoneRef.current = true;
        return;
      }

      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const rect = el.getBoundingClientRect();
      const pageTop = scrollY + rect.top;
      const pageHeight = Math.max(rect.height, 1);
      const nextScrollTop = calculateRestoreScrollTop(
        pageTop,
        pageHeight,
        clamped.pageOffsetRatio,
        READER_HEADER_HEIGHT,
      );
      window.scrollTo({ top: nextScrollTop, left: 0, behavior: "auto" });

      const layouts = measurePageLayouts(
        pageElementsRef.current,
        pages,
        nextScrollTop,
      );
      const resolved = resolvePositionFromPageLayouts(
        layouts,
        nextScrollTop,
        window.innerHeight,
        READER_HEADER_HEIGHT,
      );
      setProgress(resolved.chapterProgress);
      latestPositionRef.current = {
        pageNumber: resolved.pageNumber,
        pageOffsetRatio: resolved.pageOffsetRatio,
        completed: isReadingPositionComplete(
          resolved.pageNumber,
          resolved.pageOffsetRatio,
          pages.length,
        ),
      };
      restorationDoneRef.current = true;
    };

    const timer = window.setTimeout(tryRestore, LAYOUT_SETTLE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    user,
    pages,
    savedProgressQuery.isFetched,
    savedProgressQuery.data,
    chapter.id,
  ]);

  // Track visible page + chapter progress from page element layouts.
  useEffect(() => {
    let frame: number | null = null;

    function updateFromScroll() {
      frame = null;
      const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
      const layouts = measurePageLayouts(
        pageElementsRef.current,
        pages,
        scrollY,
      );
      if (layouts.length > 0) {
        const resolved = resolvePositionFromPageLayouts(
          layouts,
          scrollY,
          window.innerHeight,
          READER_HEADER_HEIGHT,
        );
        setProgress(resolved.chapterProgress);
        const position: SavedProgressSnapshot = {
          pageNumber: resolved.pageNumber,
          pageOffsetRatio: resolved.pageOffsetRatio,
          completed: isReadingPositionComplete(
            resolved.pageNumber,
            resolved.pageOffsetRatio,
            pages.length,
          ),
        };
        latestPositionRef.current = position;
        if (restorationDoneRef.current) {
          scheduleSave(position);
        }
      }

      if (scrollY < 40) {
        setChromeVisible(true);
      } else if (scrollY > lastScrollYRef.current + 8) {
        setChromeVisible(false);
        setShowSettings(false);
      } else if (scrollY < lastScrollYRef.current - 8) {
        setChromeVisible(true);
      }
      lastScrollYRef.current = scrollY;
    }

    function onScroll() {
      if (frame != null) return;
      frame = window.requestAnimationFrame(updateFromScroll);
    }

    function onResize() {
      onScroll();
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    onScroll();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      if (frame != null) window.cancelAnimationFrame(frame);
      if (saveTimerRef.current != null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [pages, scheduleSave, chapter.id]);

  // Best-effort flush before leaving the reader.
  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === "hidden") {
        flushSave();
      }
    }
    function onPageHide() {
      flushSave();
    }
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      flushSave();
      window.removeEventListener("pagehide", onPageHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flushSave, chapter.id]);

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
                    flushSave();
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
            <MangaBookmarkButton
              mangaId={manga.id}
              mangaSlug={manga.slug}
              variant="reader"
            />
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
            className="h-full bg-primary transition-[width] duration-150"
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
                    className="mt-2 w-full accent-primary"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Pages */}
      <main
        id="main-content"
        className="mx-auto max-w-3xl px-2 pb-32 pt-20 sm:px-4 sm:pt-24"
      >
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
                ref={(el) => setPageElement(page.id, el)}
                src={page.url}
                alt={`Page ${page.pageNumber}`}
                loading={i < 2 ? "eager" : "lazy"}
                width={page.width ?? undefined}
                height={page.height ?? undefined}
                decoding="async"
                className="mx-auto block w-full max-w-full rounded-sm bg-[rgb(var(--overlay)/0.2)]"
                style={
                  page.width && page.height
                    ? { aspectRatio: `${page.width} / ${page.height}` }
                    : undefined
                }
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
                onClick={() => flushSave()}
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
                onClick={() => flushSave()}
                className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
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
              onClick={() => flushSave()}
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
              onClick={() => flushSave()}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:opacity-90"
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
                ? "bg-primary text-primary-foreground"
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
