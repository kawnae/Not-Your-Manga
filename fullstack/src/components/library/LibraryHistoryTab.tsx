import { Link } from "@tanstack/react-router";
import { Clock } from "lucide-react";

import {
  LIBRARY_STATUS_META,
  LIBRARY_TYPE_META,
  type LibraryHistoryDay,
  type LibraryHistoryEntry,
} from "@/features/library/library-profile";

const groups: LibraryHistoryDay[] = ["Today", "Yesterday", "Earlier"];

function HistoryRow({ entry }: { entry: LibraryHistoryEntry }) {
  return (
    <li>
      <Link
        to="/manga/$slug"
        params={{ slug: entry.slug }}
        className="flex items-center gap-4 border-b border-border/60 py-3 transition-colors last:border-0 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground/30 focus-visible:ring-inset"
      >
        <div className="relative size-12 shrink-0 overflow-hidden rounded-sm border border-border bg-muted">
          {entry.coverUrl ? (
            <img
              src={entry.coverUrl}
              alt=""
              loading="lazy"
              width={96}
              height={96}
              className="h-full w-full object-cover"
            />
          ) : (
            <span
              className="grid size-full place-items-center font-display text-sm font-bold text-background/90"
              style={{
                backgroundColor: LIBRARY_TYPE_META[entry.type].token,
              }}
            >
              {entry.title.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{entry.title}</p>
          <p className="font-meta text-xs text-muted-foreground">
            {entry.chapterLabel} · {LIBRARY_TYPE_META[entry.type].label} ·{" "}
            {LIBRARY_STATUS_META[entry.status].label}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 font-meta text-xs text-muted-foreground tabular-nums">
          <Clock className="size-3.5" strokeWidth={1.5} />
          {entry.readAt}
        </span>
      </Link>
    </li>
  );
}

export function LibraryHistoryTab({
  entries,
}: {
  entries: LibraryHistoryEntry[];
}) {
  if (entries.length === 0) {
    return (
      <div className="px-6 py-14 text-center">
        <p className="text-sm font-medium text-foreground">
          No reading history
        </p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          Open a chapter from your library and your recent reads will show up
          here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {groups.map((day) => {
        const dayEntries = entries.filter((e) => e.day === day);
        if (dayEntries.length === 0) return null;
        return (
          <section key={day}>
            <h2 className="mb-2 font-meta text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
              {day}
            </h2>
            <ul className="rounded-md border border-border bg-card px-4 sm:px-5">
              {dayEntries.map((entry) => (
                <HistoryRow key={entry.id} entry={entry} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
