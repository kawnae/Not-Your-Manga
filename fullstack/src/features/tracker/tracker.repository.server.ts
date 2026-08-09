import { createAdminClient } from "@/lib/supabase/admin.server";
import { createClient } from "@/lib/supabase/server.server";
import type { Database } from "@/types/database.generated";
import type { NormalizedManga } from "@/features/catalogue-provider/provider.types";
import { normalizedMangaSchema } from "@/features/catalogue-provider/provider.schemas";

import type {
  LibraryEntryUpsertInput,
  TrackerRatingUpsertInput,
} from "./tracker.schemas.ts";
import type {
  LibraryActivity,
  LibraryEntry,
  LocalManga,
  MangaCommunityState,
  TrackingStatus,
} from "./tracker.types.ts";
import { mapLocalManga, type MangaWithStats } from "./tracker.mappers.ts";

export { mapLocalManga } from "./tracker.mappers.ts";

type LibraryRow = Database["public"]["Tables"]["library_entries"]["Row"];

type LibraryWithManga = LibraryRow & {
  manga: MangaWithStats | MangaWithStats[];
};

function one<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapEntry(row: LibraryWithManga): LibraryEntry {
  const manga = one(row.manga);
  if (!manga) throw new Error("Library entry is missing its manga reference.");
  return {
    manga: mapLocalManga(manga),
    status: row.status as TrackingStatus,
    progressChapters: row.progress_chapters,
    progressVolumes: row.progress_volumes,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const MANGA_WITH_STATS_SELECT = `
  *,
  manga_statistics (*)
`;

export async function listLibrary(userId: string): Promise<LibraryEntry[]> {
  const { data, error } = await createClient()
    .from("library_entries")
    .select(`*, manga (${MANGA_WITH_STATS_SELECT})`)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Unable to load your library.");
  return ((data ?? []) as LibraryWithManga[]).map(mapEntry);
}

export async function getLibraryActivity(
  userId: string,
): Promise<LibraryActivity> {
  const supabase = createClient();
  const [stats, ratings, profile] = await Promise.all([
    supabase
      .from("tracking_statistics")
      .select("chapters_read_lifetime")
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("ratings")
      .select("manga_id", { count: "exact", head: true })
      .eq("user_id", userId),
    supabase
      .from("profiles")
      .select("created_at")
      .eq("id", userId)
      .maybeSingle(),
  ]);
  if (stats.error || ratings.error || profile.error) {
    throw new Error("Unable to load library activity.");
  }
  return {
    chaptersReadLifetime: stats.data?.chapters_read_lifetime ?? 0,
    ratingsCount: ratings.count ?? 0,
    memberSince: profile.data?.created_at ?? null,
  };
}

export async function getCommunityState(
  userId: string,
  mangaId: string,
): Promise<MangaCommunityState> {
  const supabase = createClient();
  const [entry, rating] = await Promise.all([
    supabase
      .from("library_entries")
      .select("*")
      .eq("user_id", userId)
      .eq("manga_id", mangaId)
      .maybeSingle(),
    supabase
      .from("ratings")
      .select("rating")
      .eq("user_id", userId)
      .eq("manga_id", mangaId)
      .maybeSingle(),
  ]);
  if (entry.error || rating.error)
    throw new Error("Unable to load your tracking state.");
  return {
    libraryEntry: entry.data
      ? {
          status: entry.data.status as TrackingStatus,
          progressChapters: entry.data.progress_chapters,
          progressVolumes: entry.data.progress_volumes,
          startedAt: entry.data.started_at,
          completedAt: entry.data.completed_at,
          createdAt: entry.data.created_at,
          updatedAt: entry.data.updated_at,
        }
      : null,
    rating: rating.data?.rating ?? null,
  };
}

export async function upsertLibraryEntry(
  userId: string,
  input: LibraryEntryUpsertInput,
): Promise<void> {
  const { error } = await createClient().from("library_entries").upsert(
    {
      user_id: userId,
      manga_id: input.mangaId,
      status: input.status,
      progress_chapters: input.progressChapters,
      progress_volumes: input.progressVolumes,
    },
    { onConflict: "user_id,manga_id" },
  );
  if (error) throw new Error("Unable to update your list.");
}

export async function removeLibraryEntry(
  userId: string,
  mangaId: string,
): Promise<void> {
  const { error } = await createClient()
    .from("library_entries")
    .delete()
    .eq("user_id", userId)
    .eq("manga_id", mangaId);
  if (error) throw new Error("Unable to remove this title from your list.");
}

export async function upsertRating(
  userId: string,
  input: TrackerRatingUpsertInput,
): Promise<void> {
  const { error } = await createClient()
    .from("ratings")
    .upsert(
      { user_id: userId, manga_id: input.mangaId, rating: input.rating },
      { onConflict: "user_id,manga_id" },
    );
  if (error) throw new Error("Unable to save your rating.");
}

export async function removeRating(
  userId: string,
  mangaId: string,
): Promise<void> {
  const { error } = await createClient()
    .from("ratings")
    .delete()
    .eq("user_id", userId)
    .eq("manga_id", mangaId);
  if (error) throw new Error("Unable to remove your rating.");
}

export async function getLocalMangaBySlug(
  slug: string,
): Promise<LocalManga | null> {
  const { data, error } = await createClient()
    .from("manga")
    .select(MANGA_WITH_STATS_SELECT)
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw new Error("Unable to load manga details.");
  return data ? mapLocalManga(data as MangaWithStats) : null;
}

export async function listLegacyManga(
  page: number,
  pageSize: number,
): Promise<{ items: LocalManga[]; total: number }> {
  const from = (page - 1) * pageSize;
  const { data, error, count } = await createClient()
    .from("manga")
    .select(MANGA_WITH_STATS_SELECT, { count: "exact" })
    .order("updated_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (error) throw new Error("Unable to load saved catalogue references.");
  return {
    items: ((data ?? []) as MangaWithStats[]).map(mapLocalManga),
    total: count ?? 0,
  };
}

export async function materializeManga(
  input: NormalizedManga,
): Promise<LocalManga> {
  const manga = normalizedMangaSchema.parse(input);
  const admin = createAdminClient();
  const existing = await admin
    .from("manga")
    .select("id")
    .eq("source", manga.source)
    .eq("external_id", manga.externalId)
    .maybeSingle();
  if (existing.error) throw new Error("Unable to resolve the manga reference.");

  const values: Database["public"]["Tables"]["manga"]["Update"] = {
    source: manga.source,
    external_id: manga.externalId,
    source_url: manga.sourceUrl,
    slug: manga.slug,
    title: manga.title,
    alternative_titles: manga.alternativeTitles,
    synopsis: manga.synopsis,
    authors: manga.authors,
    artists: manga.artists,
    manga_type: manga.mangaType,
    series_status: manga.seriesStatus,
    release_year: manga.releaseYear,
    cover_url: manga.coverUrl,
    genre_names: manga.genres,
    total_chapters: manga.totalChapters,
    total_volumes: manga.totalVolumes,
    metadata_synced_at: new Date().toISOString(),
  };

  if (existing.data) {
    const { error } = await admin
      .from("manga")
      .update(values)
      .eq("id", existing.data.id);
    if (error) throw new Error("Unable to refresh the manga reference.");
  } else {
    const { error } = await admin
      .from("manga")
      .insert(values as Database["public"]["Tables"]["manga"]["Insert"]);
    if (error && error.code !== "23505")
      throw new Error("Unable to save the manga reference.");
  }

  const local = await admin
    .from("manga")
    .select(MANGA_WITH_STATS_SELECT)
    .eq("source", manga.source)
    .eq("external_id", manga.externalId)
    .single();
  if (local.error) throw new Error("Unable to load the manga reference.");
  return mapLocalManga(local.data as MangaWithStats);
}
