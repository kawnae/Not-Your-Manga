import type { Database } from "../../types/database.generated.ts";

import type { LocalManga } from "./tracker.types.ts";

type MangaRow = Database["public"]["Tables"]["manga"]["Row"];
type StatsRow = Database["public"]["Tables"]["manga_statistics"]["Row"];

export type MangaWithStats = MangaRow & {
  manga_statistics: StatsRow | StatsRow[] | null;
};

type TransitionalMangaRow = MangaWithStats & {
  /** Present only before the reader-to-tracker migration is applied. */
  author?: unknown;
  /** Present only before the reader-to-tracker migration is applied. */
  artist?: unknown;
};

function one<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function textList(value: unknown, legacyValue?: unknown): string[] {
  const values = Array.isArray(value) ? value : [];
  const normalized = values.filter(
    (item): item is string =>
      typeof item === "string" && item.trim().length > 0,
  );
  if (normalized.length > 0) return normalized;
  return typeof legacyValue === "string" && legacyValue.trim().length > 0
    ? [legacyValue]
    : [];
}

export function mapLocalManga(row: MangaWithStats): LocalManga {
  const stats = one(row.manga_statistics);
  const transitional = row as TransitionalMangaRow;
  return {
    id: row.id,
    source: row.source || "legacy",
    externalId: row.external_id ?? null,
    sourceUrl: row.source_url ?? null,
    slug: row.slug,
    title: row.title,
    alternativeTitles: textList(row.alternative_titles),
    synopsis: row.synopsis,
    authors: textList(row.authors, transitional.author),
    artists: textList(row.artists, transitional.artist),
    mangaType: row.manga_type as LocalManga["mangaType"],
    seriesStatus: row.series_status as LocalManga["seriesStatus"],
    releaseYear: row.release_year ?? null,
    coverUrl: row.cover_url ?? null,
    genres: textList(row.genre_names),
    totalChapters: row.total_chapters ?? null,
    totalVolumes: row.total_volumes ?? null,
    metadataSyncedAt: row.metadata_synced_at ?? null,
    ratingAverage: stats?.rating_average ?? 0,
    ratingCount: stats?.rating_count ?? 0,
    trackedCount: stats?.tracked_count ?? 0,
    commentCount: stats?.comment_count ?? 0,
  };
}
