import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ListFilter } from "lucide-react";

import { MangaSearchField } from "@/components/search/MangaSearchField";
import { Button } from "@/components/ui/button";
import type { LibraryEntry } from "@/features/tracker/tracker.types";
import {
  LIBRARY_STATUS_META,
  LIBRARY_STATUS_ORDER,
  LIBRARY_TYPE_META,
  LIBRARY_TYPE_ORDER,
  libraryItemStatus,
  libraryItemType,
  libraryProgressLabel,
  type LibraryComicType,
  type LibraryReadingStatus,
} from "@/features/library/library-profile";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | LibraryReadingStatus;
type TypeFilter = "all" | LibraryComicType;

const statusFilters: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "All" },
  ...LIBRARY_STATUS_ORDER.map((key) => ({
    key,
    label: LIBRARY_STATUS_META[key].label,
  })),
];

const typeFilters: { key: TypeFilter; label: string }[] = [
  { key: "all", label: "All" },
  ...LIBRARY_TYPE_ORDER.map((key) => ({
    key,
    label: LIBRARY_TYPE_META[key].label,
  })),
];

const FILTER_PANEL_TRANSITION = {
  duration: 0.22,
  ease: [0.22, 1, 0.36, 1] as const,
};

const STATUS_THUMB_TRANSITION = {
  type: "spring",
  stiffness: 520,
  damping: 34,
  mass: 0.45,
} as const;

const GRID_MOVE_TRANSITION = {
  type: "spring",
  stiffness: 260,
  damping: 34,
  mass: 0.8,
} as const;

const GRID_EASE = [0.23, 1, 0.32, 1] as const;
const GRID_LEAVE_TRANSITION = {
  duration: 0.14,
  ease: [0.4, 0, 1, 1] as const,
};
const INSTANT_TRANSITION = { duration: 0 } as const;

export function LibraryListTab({ items }: { items: LibraryEntry[] }) {
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const reduceMotion = useReducedMotion();

  const activeFilterCount = Number(typeFilter !== "all");

  const statusCounts = useMemo<Record<StatusFilter, number>>(() => {
    const counts: Record<StatusFilter, number> = {
      all: items.length,
      reading: 0,
      completed: 0,
      "on-hold": 0,
      "plan-to-read": 0,
      dropped: 0,
    };

    for (const item of items) {
      const status = libraryItemStatus(item);
      counts[status] += 1;
    }

    return counts;
  }, [items]);

  const entries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const status = libraryItemStatus(item);
      const type = libraryItemType(item.manga);
      if (statusFilter !== "all" && status !== statusFilter) {
        return false;
      }
      if (typeFilter !== "all" && type !== typeFilter) return false;
      if (!q) return true;
      const m = item.manga;
      return (
        m.title.toLowerCase().includes(q) ||
        m.authors.some((author) => author.toLowerCase().includes(q)) ||
        m.genres.some((genre) => genre.toLowerCase().includes(q))
      );
    });
  }, [items, query, statusFilter, typeFilter]);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[min(100%,18rem)] flex-1 sm:max-w-lg">
          <MangaSearchField
            id="library-list-search"
            label="Search your list"
            value={query}
            onChange={setQuery}
            placeholder="Search your list..."
            size="nav"
            className="w-full"
          />
        </div>
        <StatusFilterBar
          options={statusFilters}
          value={statusFilter}
          counts={statusCounts}
          total={items.length}
          reduceMotion={Boolean(reduceMotion)}
          onChange={setStatusFilter}
          className="ml-auto"
        />
        <Button
          type="button"
          variant="outline"
          aria-expanded={filtersOpen}
          aria-controls="library-list-filters"
          onClick={() => setFiltersOpen((open) => !open)}
          className={cn(
            "h-10 shrink-0 border-0 bg-[var(--nav-search)] px-3.5 text-[var(--nav-search-text)] shadow-none hover:bg-[var(--nav-search-row-hover)] hover:text-[var(--nav-search-text)]",
            filtersOpen && "bg-[var(--nav-search-row-active)]",
          )}
        >
          <ListFilter className="size-4" strokeWidth={1.5} aria-hidden />
          <span>Filter</span>
          {activeFilterCount > 0 ? (
            <span className="font-meta text-xs tabular-nums opacity-60">
              {activeFilterCount}
            </span>
          ) : null}
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {filtersOpen ? (
          <motion.div
            id="library-list-filters"
            key="library-list-filters"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={
              reduceMotion ? { duration: 0 } : FILTER_PANEL_TRANSITION
            }
            className="overflow-hidden"
          >
            <div className="mt-4 grid gap-5 border-y border-border py-5 lg:grid-cols-[1fr_auto] lg:items-end">
              <FilterGroup
                label="Format"
                options={typeFilters}
                value={typeFilter}
                onChange={setTypeFilter}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={activeFilterCount === 0}
                onClick={() => setTypeFilter("all")}
                className="justify-self-start px-0 text-muted-foreground hover:bg-transparent hover:text-foreground disabled:opacity-35 lg:justify-self-end lg:px-2"
              >
                Clear filters
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="relative mt-8 min-h-44">
        <motion.ul
          layout={reduceMotion ? false : true}
          className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8"
        >
          <AnimatePresence initial={false} mode="popLayout">
            {entries.map((item) => {
              const type = libraryItemType(item.manga);
              return (
                <motion.li
                  key={item.manga.id}
                  layout={reduceMotion ? false : "position"}
                  initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{
                    opacity: 0,
                    scale: 0.98,
                    transition: reduceMotion
                      ? INSTANT_TRANSITION
                      : GRID_LEAVE_TRANSITION,
                  }}
                  transition={
                    reduceMotion
                      ? INSTANT_TRANSITION
                      : {
                          layout: GRID_MOVE_TRANSITION,
                          duration: 0.2,
                          ease: GRID_EASE,
                        }
                  }
                  className="group min-w-0"
                >
                  <Link
                    to="/manga/$slug"
                    params={{ slug: item.manga.slug }}
                    className="block rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30"
                  >
                    <div className="transition-transform duration-200 ease-out group-hover:-translate-y-1 group-focus-within:-translate-y-1 motion-reduce:transform-none motion-reduce:transition-none">
                      <div
                        className={cn(
                          "relative aspect-[2/3] overflow-hidden rounded-sm bg-card ring-1 ring-border transition-shadow duration-200",
                          "group-hover:shadow-[0_8px_18px_rgba(0,0,0,0.10)] group-focus-within:shadow-[0_8px_18px_rgba(0,0,0,0.10)] dark:group-hover:shadow-[0_8px_20px_rgba(0,0,0,0.28)] dark:group-focus-within:shadow-[0_8px_20px_rgba(0,0,0,0.28)]",
                        )}
                      >
                        {item.manga.coverUrl ? (
                          <img
                            src={item.manga.coverUrl}
                            alt=""
                            loading="lazy"
                            width={768}
                            height={1024}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="grid h-full w-full place-items-center bg-gradient-to-br from-muted to-border px-3 text-center">
                            <span className="line-clamp-4 text-xs text-muted-foreground">
                              {item.manga.title}
                            </span>
                          </div>
                        )}
                      </div>
                      <h3
                        className="mt-1.5 truncate text-xs font-semibold"
                        title={item.manga.title}
                      >
                        {item.manga.title}
                      </h3>
                      <p className="truncate font-meta text-[0.6875rem] text-muted-foreground tabular-nums">
                        {LIBRARY_TYPE_META[type].label} ·{" "}
                        {libraryProgressLabel(item)}
                      </p>
                    </div>
                  </Link>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </motion.ul>

        <AnimatePresence initial={false}>
          {entries.length === 0 ? (
            <motion.div
              key="library-list-empty"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{
                opacity: 0,
                transition: reduceMotion
                  ? INSTANT_TRANSITION
                  : GRID_LEAVE_TRANSITION,
              }}
              transition={
                reduceMotion
                  ? INSTANT_TRANSITION
                  : { duration: 0.2, ease: GRID_EASE }
              }
              className="px-6 py-14 text-center"
            >
              <p className="text-sm font-medium text-foreground">
                {items.length === 0
                  ? "Your library is empty"
                  : "Nothing matches this filter"}
              </p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                {items.length === 0
                  ? "Bookmark titles from the catalogue to keep them here."
                  : "Try another status or clear your search and format filter."}
              </p>
              {items.length === 0 ? (
                <Button
                  asChild
                  className="mt-5 border border-panel-border bg-foreground text-background shadow-none hover:bg-foreground/90 hover:text-background"
                >
                  <Link to="/">Browse catalogue</Link>
                </Button>
              ) : null}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <p aria-live="polite" className="sr-only">
        {statusFilters.find((filter) => filter.key === statusFilter)?.label}:{" "}
        {entries.length} of {items.length} shown
      </p>
    </div>
  );
}

function StatusFilterBar({
  options,
  value,
  counts,
  total,
  reduceMotion,
  onChange,
  className,
}: {
  options: { key: StatusFilter; label: string }[];
  value: StatusFilter;
  counts: Record<StatusFilter, number>;
  total: number;
  reduceMotion: boolean;
  onChange: (value: StatusFilter) => void;
  className?: string;
}) {
  const uid = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.key === value),
  );

  const chooseAt = (index: number) => {
    const wrapped = (index + options.length) % options.length;
    const option = options[wrapped];
    if (!option) return;
    buttons.current[wrapped]?.focus();
    onChange(option.key);
  };

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      chooseAt(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      chooseAt(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      chooseAt(0);
    } else if (event.key === "End") {
      event.preventDefault();
      chooseAt(options.length - 1);
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label="Reading status"
      className={cn("flex flex-wrap items-center gap-1.5", className)}
    >
      {options.map((option, index) => {
        const active = index === activeIndex;
        return (
          <button
            key={option.key}
            ref={(node) => {
              buttons.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.key)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className="group relative inline-grid h-8 select-none place-items-center rounded-md px-3 outline-none active:translate-y-px focus-visible:ring-2 focus-visible:ring-ring/45"
            style={{ touchAction: "manipulation" }}
          >
            {active ? (
              <motion.span
                aria-hidden
                layoutId={reduceMotion ? undefined : `${uid}-status-thumb`}
                transition={STATUS_THUMB_TRANSITION}
                className="absolute inset-0 rounded-md bg-foreground"
              />
            ) : null}
            <span
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-0 rounded-md border transition-colors duration-200",
                active ? "border-transparent" : "border-panel-border",
              )}
            />
            <span className="relative col-start-1 row-start-1 inline-grid">
              <motion.span
                aria-hidden
                initial={false}
                animate={{ opacity: active ? 0 : 1 }}
                transition={
                  reduceMotion ? INSTANT_TRANSITION : STATUS_THUMB_TRANSITION
                }
                className="col-start-1 row-start-1 inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-foreground"
              >
                {option.label}
                <span className="font-meta text-[0.65rem] tabular-nums text-muted-foreground">
                  {counts[option.key]}
                </span>
              </motion.span>
              <motion.span
                aria-hidden
                initial={false}
                animate={{ opacity: active ? 1 : 0 }}
                transition={
                  reduceMotion ? INSTANT_TRANSITION : STATUS_THUMB_TRANSITION
                }
                className="col-start-1 row-start-1 inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-background"
              >
                {option.label}
                <span className="font-meta text-[0.65rem] tabular-nums opacity-65">
                  {counts[option.key]}
                </span>
              </motion.span>
              <span className="sr-only">
                {option.label}, {counts[option.key]} of {total}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function FilterGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2.5 font-meta text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = value === option.key;
          return (
            <Button
              key={option.key}
              type="button"
              size="sm"
              variant="outline"
              aria-pressed={active}
              onClick={() => onChange(option.key)}
              className={cn(
                "border shadow-none",
                active
                  ? "border-foreground bg-foreground text-background hover:bg-foreground/90 hover:text-background"
                  : "border-panel-border bg-panel text-foreground hover:bg-panel-hover",
              )}
            >
              {option.label}
            </Button>
          );
        })}
      </div>
    </fieldset>
  );
}
