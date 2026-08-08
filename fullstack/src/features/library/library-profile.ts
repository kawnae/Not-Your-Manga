import type {
  PublicLibraryItem,
  PublicMangaCard,
} from "@/features/catalogue/public-catalogue.types";
import type { MangaType } from "@/features/manga/schema";

export type LibraryReadingStatus =
  "reading" | "completed" | "on-hold" | "plan-to-read" | "dropped";

export type LibraryComicType = MangaType;

export const LIBRARY_STATUS_ORDER = [
  "reading",
  "completed",
  "on-hold",
  "plan-to-read",
  "dropped",
] as const satisfies readonly LibraryReadingStatus[];

export const LIBRARY_TYPE_ORDER = [
  "manga",
  "manhwa",
  "manhua",
] as const satisfies readonly LibraryComicType[];

export const LIBRARY_STATUS_META: Record<
  LibraryReadingStatus,
  { label: string; token: string }
> = {
  reading: { label: "Reading", token: "var(--library-status-reading)" },
  completed: { label: "Completed", token: "var(--library-status-completed)" },
  "on-hold": {
    label: "On-Hold",
    token: "var(--library-status-on-hold)",
  },
  "plan-to-read": {
    label: "Plan to Read",
    token: "var(--library-status-plan-to-read)",
  },
  dropped: {
    label: "Dropped",
    token: "var(--library-status-dropped)",
  },
};

export const LIBRARY_TYPE_META: Record<
  LibraryComicType,
  { label: string; token: string }
> = {
  manga: { label: "Manga", token: "var(--library-type-manga)" },
  manhwa: { label: "Manhwa", token: "var(--library-type-manhwa)" },
  manhua: { label: "Manhua", token: "var(--library-type-manhua)" },
};

export type LibraryHistoryDay = "Today" | "Yesterday" | "Earlier";

export type LibraryHistoryEntry = {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  type: LibraryComicType;
  status: LibraryReadingStatus;
  chapterLabel: string;
  readAt: string;
  day: LibraryHistoryDay;
};

export type LibraryProfileStats = {
  totals: {
    titles: number;
    reading: number;
    completed: number;
    comments: number;
  };
  statusCounts: Record<LibraryReadingStatus, number>;
  typeCounts: Record<LibraryComicType, number>;
  lastReadAt: string | null;
};

export function libraryItemStatus(
  item: PublicLibraryItem,
): LibraryReadingStatus {
  if (item.progress?.completed) return "completed";
  if (item.progress) return "reading";
  return "plan-to-read";
}

export function libraryItemType(manga: PublicMangaCard): LibraryComicType {
  return manga.mangaType;
}

export function libraryProgressLabel(item: PublicLibraryItem): string {
  const { progress, manga } = item;
  const latest = manga.latestChapter;
  if (progress?.completed) {
    return `Completed · Ch. ${progress.chapterNumber}`;
  }
  if (progress) {
    return `Reading · Ch. ${progress.chapterNumber} · p. ${progress.lastPageNumber}`;
  }
  if (latest) {
    return `Ch. ${latest.chapterNumber}`;
  }
  return "No chapters yet";
}

export function deriveLibraryProfileStats(
  items: PublicLibraryItem[],
  commentsCount = 0,
): LibraryProfileStats {
  const statusCounts: Record<LibraryReadingStatus, number> = {
    reading: 0,
    completed: 0,
    "on-hold": 0,
    "plan-to-read": 0,
    dropped: 0,
  };
  const typeCounts: Record<LibraryComicType, number> = {
    manga: 0,
    manhwa: 0,
    manhua: 0,
  };

  let lastReadAt: string | null = null;

  for (const item of items) {
    const status = libraryItemStatus(item);
    statusCounts[status] += 1;
    typeCounts[libraryItemType(item.manga)] += 1;

    const updated = item.progress?.updatedAt ?? null;
    if (updated && (!lastReadAt || updated > lastReadAt)) {
      lastReadAt = updated;
    }
  }

  return {
    totals: {
      titles: items.length,
      reading: statusCounts.reading,
      completed: statusCounts.completed,
      comments: Math.max(0, Math.trunc(commentsCount)),
    },
    statusCounts,
    typeCounts,
    lastReadAt,
  };
}

function startOfLocalDay(date: Date): number {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

export function historyDayForTimestamp(
  iso: string,
  now: Date = new Date(),
): LibraryHistoryDay {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "Earlier";

  const todayStart = startOfLocalDay(now);
  const thenStart = startOfLocalDay(then);
  const dayMs = 24 * 60 * 60 * 1000;
  const diffDays = Math.round((todayStart - thenStart) / dayMs);

  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return "Earlier";
}

export function formatRelativeReadAt(
  iso: string,
  now: Date = new Date(),
): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "—";

  const deltaMs = now.getTime() - then.getTime();
  if (deltaMs < 0) {
    return then.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  const minutes = Math.floor(deltaMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;

  return then.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function deriveLibraryHistory(
  items: PublicLibraryItem[],
  now: Date = new Date(),
): LibraryHistoryEntry[] {
  return items
    .filter((item) => item.progress != null)
    .slice()
    .sort((a, b) =>
      (b.progress?.updatedAt ?? "").localeCompare(a.progress?.updatedAt ?? ""),
    )
    .map((item) => {
      const progress = item.progress!;
      return {
        id: item.manga.id,
        slug: item.manga.slug,
        title: item.manga.title,
        coverUrl: item.manga.coverUrl,
        type: libraryItemType(item.manga),
        status: libraryItemStatus(item),
        chapterLabel: `Ch. ${progress.chapterNumber}`,
        readAt: formatRelativeReadAt(progress.updatedAt, now),
        day: historyDayForTimestamp(progress.updatedAt, now),
      } satisfies LibraryHistoryEntry;
    });
}

export type LibraryTab = "summary" | "list" | "history" | "comments";

const LIBRARY_TABS = [
  "summary",
  "list",
  "history",
  "comments",
] as const satisfies readonly LibraryTab[];

/** Default landing tab is list (My Library). */
export function parseLibraryTab(raw: unknown): LibraryTab {
  if (typeof raw !== "string") return "list";
  return (LIBRARY_TABS as readonly string[]).includes(raw)
    ? (raw as LibraryTab)
    : "list";
}
