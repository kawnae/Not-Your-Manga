/**
 * Client-only recent manga search history.
 * Persists selected live-search manga in localStorage — never sent to the server.
 */

export const RECENT_MANGA_SEARCHES_STORAGE_KEY = "nym:recent-manga-searches:v1";
export const RECENT_MANGA_SEARCHES_LIMIT = 6;

export type RecentMangaSearchItem = {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  author: string;
  latestChapterLabel: string | null;
  selectedAt: number;
};

export type RecentMangaSearchSource = {
  id: string;
  slug: string;
  title: string;
  coverUrl: string | null;
  author: string;
  latestChapterLabel: string | null;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isOptionalString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function isRecentMangaSearchItem(
  value: unknown,
): value is RecentMangaSearchItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    isNonEmptyString(item.id) &&
    isNonEmptyString(item.slug) &&
    isNonEmptyString(item.title) &&
    isOptionalString(item.coverUrl) &&
    typeof item.author === "string" &&
    isOptionalString(item.latestChapterLabel) &&
    typeof item.selectedAt === "number" &&
    Number.isFinite(item.selectedAt)
  );
}

/** Parse stored JSON into a safe, deduped, capped history list. */
export function parseRecentMangaSearches(
  raw: string | null,
): RecentMangaSearchItem[] {
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const items: RecentMangaSearchItem[] = [];

    for (const entry of parsed) {
      if (!isRecentMangaSearchItem(entry)) continue;
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      items.push({
        id: entry.id,
        slug: entry.slug.trim(),
        title: entry.title.trim(),
        coverUrl: entry.coverUrl,
        author: entry.author.trim(),
        latestChapterLabel: entry.latestChapterLabel,
        selectedAt: entry.selectedAt,
      });
      if (items.length >= RECENT_MANGA_SEARCHES_LIMIT) break;
    }

    return items.sort((a, b) => b.selectedAt - a.selectedAt);
  } catch {
    return [];
  }
}

export function serializeRecentMangaSearches(
  items: RecentMangaSearchItem[],
): string {
  return JSON.stringify(items.slice(0, RECENT_MANGA_SEARCHES_LIMIT));
}

export function upsertRecentMangaSearch(
  items: RecentMangaSearchItem[],
  source: RecentMangaSearchSource,
  selectedAt = Date.now(),
): RecentMangaSearchItem[] {
  const next: RecentMangaSearchItem = {
    id: source.id,
    slug: source.slug,
    title: source.title,
    coverUrl: source.coverUrl,
    author: source.author,
    latestChapterLabel: source.latestChapterLabel,
    selectedAt,
  };

  return [next, ...items.filter((item) => item.id !== next.id)].slice(
    0,
    RECENT_MANGA_SEARCHES_LIMIT,
  );
}

export function removeRecentMangaSearch(
  items: RecentMangaSearchItem[],
  mangaId: string,
): RecentMangaSearchItem[] {
  return items.filter((item) => item.id !== mangaId);
}

export function readRecentMangaSearches(): RecentMangaSearchItem[] {
  if (typeof window === "undefined") return [];

  try {
    return parseRecentMangaSearches(
      window.localStorage.getItem(RECENT_MANGA_SEARCHES_STORAGE_KEY),
    );
  } catch {
    return [];
  }
}

export function writeRecentMangaSearches(items: RecentMangaSearchItem[]): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      RECENT_MANGA_SEARCHES_STORAGE_KEY,
      serializeRecentMangaSearches(items),
    );
  } catch {
    // Quota / private mode — ignore; in-memory state still works for the session.
  }
}
