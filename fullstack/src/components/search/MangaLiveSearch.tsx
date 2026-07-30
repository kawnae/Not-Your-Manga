import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";

import { MangaSearchField } from "@/components/search/MangaSearchField";
import { searchPublishedMangaLive } from "@/features/catalogue/public-catalogue.functions";
import { publicCatalogueQueryKeys } from "@/features/catalogue/public-catalogue.query-keys";
import type { PublicMangaLiveSearchItem } from "@/features/catalogue/public-catalogue.types";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useRecentMangaSearches } from "@/hooks/useRecentMangaSearches";
import { buildSearchPageParams } from "@/lib/search-page";
import { cn } from "@/lib/utils";

const LIVE_LIMIT = 6;
const DEBOUNCE_MS = 250;

type NavigableMangaItem = {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  author: string;
  latestChapterLabel: string | null;
  genres?: PublicMangaLiveSearchItem["genres"];
};

type MangaLiveSearchProps = {
  className?: string;
  size?: "nav" | "page";
  initialQuery?: string;
  autoFocus?: boolean;
  /** Portal the dropdown to `document.body` (nav). Disable inside dialogs. */
  portal?: boolean;
  /** Called after navigating to advanced search or a result (e.g. close mobile dialog). */
  onClose?: () => void;
};

export function MangaLiveSearch({
  className,
  size = "nav",
  initialQuery = "",
  autoFocus = false,
  portal = true,
  onClose,
}: MangaLiveSearchProps) {
  const navigate = useNavigate();
  const reactId = useId();
  const listboxId = `${reactId}-listbox`;
  const inputId = `${reactId}-input`;
  const {
    items: recentItems,
    remember,
    remove: removeRecent,
  } = useRecentMangaSearches();

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<CSSProperties | null>(
    null,
  );

  const trimmed = query.trim();
  const debouncedQuery = useDebouncedValue(trimmed, DEBOUNCE_MS);
  const canSearch = debouncedQuery.length >= 2;
  const showHistory = open && trimmed.length === 0 && recentItems.length > 0;

  const liveQuery = useQuery({
    queryKey: publicCatalogueQueryKeys.liveSearch(debouncedQuery, LIVE_LIMIT),
    queryFn: async () => {
      const result = await searchPublishedMangaLive({
        data: { query: debouncedQuery, limit: LIVE_LIMIT },
      });
      if (!result.ok) throw new Error(result.error.message);
      return result.data;
    },
    enabled: canSearch && open,
    staleTime: 30_000,
  });

  const liveItems = liveQuery.data?.items ?? [];
  const showLive =
    open &&
    trimmed.length >= 2 &&
    (liveQuery.isFetching ||
      liveQuery.isError ||
      liveQuery.isSuccess ||
      debouncedQuery !== trimmed);
  const showDropdown = showHistory || showLive;
  const navigableItems: NavigableMangaItem[] = showHistory
    ? recentItems
    : showLive
      ? liveItems
      : [];

  useLayoutEffect(() => {
    if (!portal || !showDropdown || !rootRef.current) {
      setDropdownStyle(null);
      return;
    }

    const update = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      setDropdownStyle({
        position: "fixed",
        top: rect.bottom + 8,
        left: rect.left,
        width: rect.width,
        zIndex: 80,
      });
    };

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [
    portal,
    showDropdown,
    showHistory,
    recentItems.length,
    liveItems.length,
    liveQuery.isFetching,
    liveQuery.isError,
  ]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [debouncedQuery, showHistory, navigableItems.length]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: globalThis.MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target)) return;
      const listbox = document.getElementById(listboxId);
      if (listbox?.contains(target)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open, listboxId]);

  function goToAdvanced() {
    setOpen(false);
    onClose?.();
    void navigate({
      to: "/search",
      search: buildSearchPageParams(query),
    });
  }

  function selectManga(item: NavigableMangaItem) {
    remember(item);
    setOpen(false);
    onClose?.();
    void navigate({
      to: "/manga/$slug",
      params: { slug: item.slug },
    });
  }

  function onRemoveRecent(mangaId: string) {
    const nextLength = recentItems.filter((item) => item.id !== mangaId).length;
    removeRecent(mangaId);
    setActiveIndex(-1);
    inputRef.current?.focus();
    if (nextLength === 0) {
      setOpen(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      if (navigableItems.length === 0) return;
      setActiveIndex((index) => (index + 1) % navigableItems.length);
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (navigableItems.length === 0) return;
      setActiveIndex((index) =>
        index <= 0 ? navigableItems.length - 1 : index - 1,
      );
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (activeIndex >= 0 && navigableItems[activeIndex]) {
        selectManga(navigableItems[activeIndex]);
        return;
      }
      if (trimmed.length > 0) {
        goToAdvanced();
      }
    }
  }

  const activeDescendant =
    activeIndex >= 0 && navigableItems[activeIndex]
      ? `${listboxId}-option-${navigableItems[activeIndex].id}`
      : undefined;

  const waitingForDebounce = trimmed.length >= 2 && debouncedQuery !== trimmed;
  const showLoading =
    showLive &&
    (waitingForDebounce ||
      (canSearch && liveQuery.isFetching && !liveQuery.data));

  const dropdown = showDropdown ? (
    <LiveSearchDropdown
      listboxId={listboxId}
      style={portal ? (dropdownStyle ?? undefined) : undefined}
      className={portal ? undefined : "mt-3"}
      mode={showHistory ? "history" : "live"}
      showLoading={showLoading}
      isError={showLive && liveQuery.isError}
      items={navigableItems}
      activeIndex={activeIndex}
      onActiveIndexChange={setActiveIndex}
      onAdvanced={goToAdvanced}
      onSelect={selectManga}
      onRemoveRecent={onRemoveRecent}
    />
  ) : null;

  return (
    <div ref={rootRef} className={cn("relative min-w-0", className)}>
      <MangaSearchField
        id={inputId}
        inputRef={inputRef}
        value={query}
        onChange={(value) => {
          setQuery(value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        size={size}
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listboxId}
        aria-activedescendant={activeDescendant}
        aria-autocomplete="list"
        advancedSlot={
          <button
            type="button"
            onClick={goToAdvanced}
            aria-label="Open advanced manga search"
            className={cn(
              "inline-flex h-8 items-center rounded-md px-2.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              size === "nav"
                ? "text-[var(--nav-search-text)]/65 hover:bg-[var(--nav-control-hover)] hover:text-[var(--nav-search-text)]"
                : "text-muted-foreground hover:bg-surface hover:text-foreground",
              size === "page" && "h-9 px-3 text-sm",
            )}
          >
            Advance
          </button>
        }
      />

      {portal
        ? dropdown && dropdownStyle
          ? createPortal(dropdown, document.body)
          : null
        : dropdown}
    </div>
  );
}

function LiveSearchDropdown({
  listboxId,
  style,
  className,
  mode,
  showLoading,
  isError,
  items,
  activeIndex,
  onActiveIndexChange,
  onAdvanced,
  onSelect,
  onRemoveRecent,
}: {
  listboxId: string;
  style?: CSSProperties;
  className?: string;
  mode: "history" | "live";
  showLoading: boolean;
  isError: boolean;
  items: NavigableMangaItem[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onAdvanced: () => void;
  onSelect: (item: NavigableMangaItem) => void;
  onRemoveRecent: (mangaId: string) => void;
}): ReactNode {
  return (
    <div
      id={listboxId}
      role="listbox"
      aria-label={
        mode === "history" ? "Recent manga searches" : "Manga search results"
      }
      style={style}
      className={cn(
        "overflow-hidden rounded-xl border-0 bg-[var(--nav-search-dropdown)] text-[var(--nav-search-text)] shadow-soft",
        className,
      )}
    >
      {mode === "history" ? (
        <>
          <p className="px-3 pb-1 pt-3 font-meta text-[0.6875rem] uppercase tracking-[0.14em] text-[var(--nav-search-muted)]">
            Recent searches
          </p>
          <ul
            className="max-h-[min(24rem,70vh)] overflow-y-auto px-1.5 pb-1.5"
            onMouseLeave={() => onActiveIndexChange(-1)}
          >
            {items.map((item, index) => (
              <HistoryRow
                key={item.id}
                listboxId={listboxId}
                item={item}
                active={index === activeIndex}
                onActive={() => onActiveIndexChange(index)}
                onSelect={() => onSelect(item)}
                onRemove={() => onRemoveRecent(item.id)}
              />
            ))}
          </ul>
        </>
      ) : showLoading ? (
        <div className="space-y-2 p-3" aria-busy="true">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex gap-3">
              <div className="h-14 w-10 shrink-0 animate-pulse rounded bg-[var(--nav-search-skeleton)]" />
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-2">
                <div className="h-3 w-[70%] animate-pulse rounded bg-[var(--nav-search-skeleton)]" />
                <div className="h-2.5 w-1/2 animate-pulse rounded bg-[var(--nav-search-skeleton)]" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <p className="px-4 py-6 text-center text-sm text-[var(--nav-search-muted)]">
          Could not search right now. Try again.
        </p>
      ) : items.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-sm text-[var(--nav-search-text)]">
            No manga found.
          </p>
          <button
            type="button"
            onClick={onAdvanced}
            className="mt-3 text-sm font-medium text-[var(--nav-search-text)] transition hover:opacity-80"
          >
            Open advanced search
          </button>
        </div>
      ) : (
        <ul
          className="max-h-[min(24rem,70vh)] overflow-y-auto px-1.5 py-1.5"
          onMouseLeave={() => onActiveIndexChange(-1)}
        >
          {items.map((item, index) => (
            <li key={item.id} role="presentation">
              <Link
                id={`${listboxId}-option-${item.id}`}
                role="option"
                aria-selected={index === activeIndex}
                to="/manga/$slug"
                params={{ slug: item.slug }}
                onClick={(event) => {
                  event.preventDefault();
                  onSelect(item);
                }}
                onMouseEnter={() => onActiveIndexChange(index)}
                className={cn(
                  "flex gap-3 rounded-lg px-2.5 py-2.5 text-[var(--nav-search-text)] transition-colors duration-200",
                  index === activeIndex
                    ? "bg-[var(--nav-search-row-active)]"
                    : "hover:bg-[var(--nav-search-row-hover)]",
                )}
              >
                <MangaResultThumb coverUrl={item.coverUrl} />
                <MangaResultMeta item={item} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function HistoryRow({
  listboxId,
  item,
  active,
  onActive,
  onSelect,
  onRemove,
}: {
  listboxId: string;
  item: NavigableMangaItem;
  active: boolean;
  onActive: () => void;
  onSelect: () => void;
  onRemove: () => void;
}) {
  function handleRemove(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    onRemove();
  }

  return (
    <li role="presentation" className="relative">
      <Link
        id={`${listboxId}-option-${item.id}`}
        role="option"
        aria-selected={active}
        to="/manga/$slug"
        params={{ slug: item.slug }}
        onClick={(event) => {
          event.preventDefault();
          onSelect();
        }}
        onMouseEnter={onActive}
        className={cn(
          "flex gap-3 rounded-lg py-2.5 pl-2.5 pr-11 text-[var(--nav-search-text)] transition-colors duration-200",
          active
            ? "bg-[var(--nav-search-row-active)]"
            : "hover:bg-[var(--nav-search-row-hover)]",
        )}
      >
        <MangaResultThumb coverUrl={item.coverUrl} />
        <MangaResultMeta item={item} />
      </Link>
      <button
        type="button"
        tabIndex={0}
        aria-label={`Remove ${item.title} from recent searches`}
        onClick={handleRemove}
        onMouseEnter={onActive}
        className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-[var(--nav-search-muted)] transition-colors duration-200 hover:bg-[var(--nav-search-row-hover)] hover:text-[var(--nav-search-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </li>
  );
}

function MangaResultThumb({ coverUrl }: { coverUrl: string | null }) {
  return (
    <div className="h-14 w-10 shrink-0 overflow-hidden rounded bg-[var(--nav-search-skeleton)]">
      {coverUrl ? (
        <img
          src={coverUrl}
          alt=""
          width={40}
          height={56}
          className="h-full w-full object-cover"
        />
      ) : null}
    </div>
  );
}

function MangaResultMeta({ item }: { item: NavigableMangaItem }) {
  return (
    <div className="min-w-0 flex-1 pr-1">
      <p className="truncate text-sm font-medium text-[var(--nav-search-text)]">
        {item.title}
      </p>
      <p className="mt-0.5 truncate text-xs text-[var(--nav-search-muted)]">
        {item.author}
        {item.latestChapterLabel ? ` · ${item.latestChapterLabel}` : null}
      </p>
      {item.genres && item.genres.length > 0 ? (
        <p className="mt-1 truncate font-meta text-[0.6875rem] text-[var(--nav-search-muted)]">
          {item.genres.map((genre) => genre.name).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}
