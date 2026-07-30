/**
 * Pure search helpers for published manga — ranking and matching only.
 * No Supabase / server imports.
 */

export type MangaSearchCandidate = {
  id: string;
  title: string;
  alternativeTitles: string[];
  author: string;
};

/** Case-insensitive match against title, alternative titles, and author. */
export function mangaMatchesSearchQuery(
  manga: MangaSearchCandidate,
  rawQuery: string,
): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;

  if (manga.title.toLowerCase().includes(query)) return true;
  if (manga.author.toLowerCase().includes(query)) return true;
  return manga.alternativeTitles.some((title) =>
    title.toLowerCase().includes(query),
  );
}

/**
 * Lower rank = higher relevance.
 * 0 exact title → 1 title prefix → 2 title contains → 3 alt title → 4 author
 */
export function mangaSearchRelevanceRank(
  manga: MangaSearchCandidate,
  rawQuery: string,
): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 100;

  const title = manga.title.toLowerCase();
  if (title === query) return 0;
  if (title.startsWith(query)) return 1;
  if (title.includes(query)) return 2;

  if (
    manga.alternativeTitles.some((alt) => alt.toLowerCase().includes(query))
  ) {
    return 3;
  }

  if (manga.author.toLowerCase().includes(query)) return 4;

  return 100;
}

export function compareMangaSearchRelevance(
  a: MangaSearchCandidate,
  b: MangaSearchCandidate,
  rawQuery: string,
): number {
  const rankDelta =
    mangaSearchRelevanceRank(a, rawQuery) -
    mangaSearchRelevanceRank(b, rawQuery);
  if (rankDelta !== 0) return rankDelta;
  return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

/** Escape `%`, `_`, and `\` for PostgreSQL ILIKE patterns. */
export function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/**
 * Build a PostgREST `.or()` clause for ILIKE filters.
 * Values are double-quoted so commas / reserved chars in the query are safe.
 */
export function buildIlikeOrFilter(
  columns: string[],
  rawQuery: string,
): string {
  const pattern = `%${escapeIlikePattern(rawQuery.trim())}%`;
  const quoted = `"${pattern.replace(/"/g, '\\"')}"`;
  return columns.map((column) => `${column}.ilike.${quoted}`).join(",");
}
