/**
 * Public catalogue reads.
 *
 * Uses the SSR cookie Supabase client (publishable key) so every query is
 * subject to RLS — never the service-role client. Explicit publication /
 * upload-status filters below are defense-in-depth on top of RLS, not a
 * replacement for it.
 */

import { createClient } from "@/lib/supabase/server.server";
import type { Database } from "@/types/database.generated";
import type { ReadingProgressUpsertInput } from "@/features/library/schema";
import {
  clampPageOffsetRatio,
  isReadingPositionComplete,
} from "@/features/library/reading-progress.position";

import {
  asMangaType,
  asSeriesStatus,
  mapCatalogueDbError,
} from "../admin/catalogue/catalogue.db-map.ts";
import {
  catalogueNotFound,
  catalogueValidation,
} from "./public-catalogue.errors.ts";
import {
  buildCoverUrl,
  buildPageUrl,
  clampPageNumber,
  findAdjacentChapterIds,
} from "./public-catalogue.mappers.ts";
import type { ListPublicMangaInput } from "./public-catalogue.schemas.ts";
import type {
  PublicChapterPage,
  PublicChapterReader,
  PublicChapterSummary,
  PublicGenre,
  PublicLibraryItem,
  PublicLibraryProgress,
  PublicMangaCard,
  PublicMangaDetail,
  PublicMangaListResult,
  PublicReadingProgress,
} from "./public-catalogue.types.ts";

type SupabaseClient = ReturnType<typeof createClient>;

type MangaStatisticsRow =
  Database["public"]["Tables"]["manga_statistics"]["Row"];

type MangaCardQueryRow = Database["public"]["Tables"]["manga"]["Row"] & {
  genres: { genre: PublicGenre | null }[] | null;
  manga_statistics: MangaStatisticsRow | MangaStatisticsRow[] | null;
  manga_covers: { id: string }[] | null;
};

const MANGA_CARD_SELECT = `
  id,
  title,
  alternative_titles,
  slug,
  synopsis,
  author,
  artist,
  serialization,
  manga_type,
  series_status,
  publication_status,
  release_year,
  published_at,
  created_at,
  updated_at,
  genres:manga_genres (
    genre:genres (
      id,
      slug,
      name
    )
  ),
  manga_statistics (*),
  manga_covers (
    id
  )
`;

function unwrapStatistics(
  value: MangaStatisticsRow | MangaStatisticsRow[] | null | undefined,
): MangaStatisticsRow | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapGenres(
  rows: { genre: PublicGenre | null }[] | null | undefined,
): PublicGenre[] {
  return (rows ?? [])
    .map((row) => row.genre)
    .filter((genre): genre is PublicGenre => genre !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function activeCoverId(
  covers: { id: string }[] | null | undefined,
): string | null {
  return covers?.[0]?.id ?? null;
}

function mapMangaCardRow(
  row: MangaCardQueryRow,
  latestChapter: PublicChapterSummary | null,
): PublicMangaCard {
  const statistics = unwrapStatistics(row.manga_statistics);

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    alternativeTitles: row.alternative_titles,
    synopsis: row.synopsis,
    author: row.author,
    mangaType: asMangaType(row.manga_type),
    seriesStatus: asSeriesStatus(row.series_status),
    releaseYear: row.release_year,
    coverUrl: buildCoverUrl(activeCoverId(row.manga_covers)),
    genres: mapGenres(row.genres),
    ratingAverage: statistics?.rating_average ?? 0,
    bookmarkCount: statistics?.bookmark_count ?? 0,
    latestChapter,
  };
}

function mapMangaDetailRow(
  row: MangaCardQueryRow,
  latestChapter: PublicChapterSummary | null,
): PublicMangaDetail {
  const statistics = unwrapStatistics(row.manga_statistics);

  return {
    ...mapMangaCardRow(row, latestChapter),
    artist: row.artist,
    serialization: row.serialization,
    publishedChapterCount: statistics?.published_chapter_count ?? 0,
    ratingCount: statistics?.rating_count ?? 0,
    viewCount: statistics?.view_count ?? 0,
  };
}

async function fetchLatestChapters(
  supabase: SupabaseClient,
  mangaIds: string[],
): Promise<Map<string, PublicChapterSummary>> {
  const latest = new Map<string, PublicChapterSummary>();
  if (mangaIds.length === 0) return latest;

  const { data, error } = await supabase
    .from("chapters")
    .select("id, manga_id, chapter_number, title, volume_number, published_at")
    .in("manga_id", mangaIds)
    .eq("publication_status", "published")
    .order("chapter_number", { ascending: false });

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  for (const row of data ?? []) {
    if (!latest.has(row.manga_id)) {
      latest.set(row.manga_id, {
        id: row.id,
        chapterNumber: row.chapter_number,
        title: row.title,
        volumeNumber: row.volume_number,
        publishedAt: row.published_at,
      });
    }
  }

  return latest;
}

async function resolveGenreFilterMangaIds(
  supabase: SupabaseClient,
  genreSlug: string | null | undefined,
): Promise<string[] | null> {
  if (!genreSlug) return null;

  const { data: genre, error: genreError } = await supabase
    .from("genres")
    .select("id")
    .eq("slug", genreSlug)
    .maybeSingle();

  if (genreError) {
    throw mapCatalogueDbError(genreError, "genre");
  }

  if (!genre) return [];

  const { data, error } = await supabase
    .from("manga_genres")
    .select("manga_id")
    .eq("genre_id", genre.id);

  if (error) {
    throw mapCatalogueDbError(error, "genre");
  }

  return (data ?? []).map((row) => row.manga_id);
}

function applyPublicMangaFilters(
  query: ReturnType<SupabaseClient["from"]>,
  input: ListPublicMangaInput,
  genreMangaIds: string[] | null,
) {
  let filtered = query.eq("publication_status", "published");

  if (genreMangaIds !== null) {
    filtered =
      genreMangaIds.length === 0
        ? filtered.eq("id", "00000000-0000-0000-0000-000000000000")
        : filtered.in("id", genreMangaIds);
  }

  const trimmed = input.search.trim();
  if (trimmed) {
    const pattern = `%${trimmed}%`;
    filtered = filtered.or(`title.ilike.${pattern},author.ilike.${pattern}`);
  }

  return filtered;
}

function applyPublicMangaSort(
  query: ReturnType<SupabaseClient["from"]>,
  sort: ListPublicMangaInput["sort"],
) {
  switch (sort) {
    case "published_at":
      return query.order("published_at", { ascending: false });
    case "title":
      return query.order("title", { ascending: true });
    case "rating":
      return query.order("rating_average", {
        ascending: false,
        referencedTable: "manga_statistics",
      });
    case "updated_at":
    default:
      return query.order("updated_at", { ascending: false });
  }
}

export async function listPublishedManga(
  input: ListPublicMangaInput,
): Promise<PublicMangaListResult> {
  const supabase = createClient();
  const genreMangaIds = await resolveGenreFilterMangaIds(
    supabase,
    input.genreSlug,
  );

  const from = (input.page - 1) * input.pageSize;
  const to = from + input.pageSize - 1;

  let query = supabase
    .from("manga")
    .select(MANGA_CARD_SELECT, { count: "exact" });
  query = applyPublicMangaFilters(query, input, genreMangaIds);
  query = applyPublicMangaSort(query, input.sort);

  const { data, error, count } = await query.range(from, to);

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  const rows = (data ?? []) as MangaCardQueryRow[];
  const latestChapters = await fetchLatestChapters(
    supabase,
    rows.map((row) => row.id),
  );

  return {
    items: rows.map((row) =>
      mapMangaCardRow(row, latestChapters.get(row.id) ?? null),
    ),
    total: count ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  };
}

export async function getPublishedMangaBySlug(
  slug: string,
): Promise<PublicMangaDetail> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("manga")
    .select(MANGA_CARD_SELECT)
    .eq("slug", slug)
    .eq("publication_status", "published")
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  if (!data) {
    throw catalogueNotFound("This manga could not be found.");
  }

  const row = data as MangaCardQueryRow;
  const latestChapters = await fetchLatestChapters(supabase, [row.id]);

  return mapMangaDetailRow(row, latestChapters.get(row.id) ?? null);
}

async function resolvePublishedMangaId(
  supabase: SupabaseClient,
  slug: string,
): Promise<{ id: string; title: string; slug: string }> {
  const { data, error } = await supabase
    .from("manga")
    .select("id, slug, title")
    .eq("slug", slug)
    .eq("publication_status", "published")
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  if (!data) {
    throw catalogueNotFound("This manga could not be found.");
  }

  return data;
}

export async function listPublishedChapters(
  slug: string,
): Promise<PublicChapterSummary[]> {
  const supabase = createClient();
  const manga = await resolvePublishedMangaId(supabase, slug);

  const { data, error } = await supabase
    .from("chapters")
    .select("id, chapter_number, title, volume_number, published_at")
    .eq("manga_id", manga.id)
    .eq("publication_status", "published")
    .order("chapter_number", { ascending: false });

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    chapterNumber: row.chapter_number,
    title: row.title,
    volumeNumber: row.volume_number,
    publishedAt: row.published_at,
  }));
}

export async function listReadyChapterPages(
  chapterId: string,
): Promise<PublicChapterPage[]> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("chapter_pages")
    .select("id, page_number, width, height")
    .eq("chapter_id", chapterId)
    .eq("upload_status", "ready")
    .order("page_number", { ascending: true });

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    pageNumber: row.page_number,
    url: buildPageUrl(row.id),
    width: typeof row.width === "number" && row.width > 0 ? row.width : null,
    height:
      typeof row.height === "number" && row.height > 0 ? row.height : null,
  }));
}

export async function getPublishedChapterByMangaSlugAndId(
  slug: string,
  chapterId: string,
): Promise<PublicChapterReader> {
  const supabase = createClient();
  const manga = await resolvePublishedMangaId(supabase, slug);

  const { data: chapterRows, error: chaptersError } = await supabase
    .from("chapters")
    .select("id, chapter_number, title, volume_number, published_at")
    .eq("manga_id", manga.id)
    .eq("publication_status", "published")
    .order("chapter_number", { ascending: true });

  if (chaptersError) {
    throw mapCatalogueDbError(chaptersError, "chapter");
  }

  const orderedChapters = chapterRows ?? [];
  const currentChapter = orderedChapters.find((row) => row.id === chapterId);

  if (!currentChapter) {
    throw catalogueNotFound("This chapter could not be found.");
  }

  const { previousChapterId, nextChapterId } = findAdjacentChapterIds(
    orderedChapters.map((row) => row.id),
    chapterId,
  );

  const pages = await listReadyChapterPages(chapterId);

  return {
    manga: { id: manga.id, slug: manga.slug, title: manga.title },
    chapter: {
      id: currentChapter.id,
      chapterNumber: currentChapter.chapter_number,
      title: currentChapter.title,
      volumeNumber: currentChapter.volume_number,
      publishedAt: currentChapter.published_at,
    },
    pages,
    previousChapterId,
    nextChapterId,
  };
}

export async function getPublishedChapterReader(input: {
  slug: string;
  chapterId: string;
}): Promise<PublicChapterReader> {
  return getPublishedChapterByMangaSlugAndId(input.slug, input.chapterId);
}

export async function listGenres(): Promise<PublicGenre[]> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("genres")
    .select("id, slug, name")
    .order("name", { ascending: true });

  if (error) {
    throw mapCatalogueDbError(error, "genre");
  }

  return data ?? [];
}

export async function getRelatedManga(
  slug: string,
  limit = 4,
): Promise<PublicMangaCard[]> {
  const supabase = createClient();

  const { data: mangaRow, error: mangaError } = await supabase
    .from("manga")
    .select("id")
    .eq("slug", slug)
    .eq("publication_status", "published")
    .maybeSingle();

  if (mangaError) {
    throw mapCatalogueDbError(mangaError, "manga");
  }

  if (!mangaRow) return [];

  const { data: genreLinks, error: genreError } = await supabase
    .from("manga_genres")
    .select("genre_id")
    .eq("manga_id", mangaRow.id);

  if (genreError) {
    throw mapCatalogueDbError(genreError, "genre");
  }

  const genreIds = (genreLinks ?? []).map((row) => row.genre_id);
  if (genreIds.length === 0) return [];

  const { data: relatedLinks, error: relatedError } = await supabase
    .from("manga_genres")
    .select("manga_id")
    .in("genre_id", genreIds)
    .neq("manga_id", mangaRow.id);

  if (relatedError) {
    throw mapCatalogueDbError(relatedError, "genre");
  }

  const relatedIds = Array.from(
    new Set((relatedLinks ?? []).map((row) => row.manga_id)),
  );
  if (relatedIds.length === 0) return [];

  const { data, error } = await supabase
    .from("manga")
    .select(MANGA_CARD_SELECT)
    .in("id", relatedIds)
    .eq("publication_status", "published")
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  const rows = (data ?? []) as MangaCardQueryRow[];
  const latestChapters = await fetchLatestChapters(
    supabase,
    rows.map((row) => row.id),
  );

  return rows.map((row) =>
    mapMangaCardRow(row, latestChapters.get(row.id) ?? null),
  );
}

type ReadingProgressChapterRef =
  | { chapter_number: number; manga_id: string }
  | { chapter_number: number; manga_id: string }[]
  | null;

function unwrapProgressChapter(
  value: ReadingProgressChapterRef,
): { chapter_number: number; manga_id: string } | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function listLibraryForUser(
  userId: string,
): Promise<PublicLibraryItem[]> {
  const supabase = createClient();

  const { data: bookmarkRows, error: bookmarkError } = await supabase
    .from("bookmarks")
    .select("manga_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (bookmarkError) {
    throw mapCatalogueDbError(bookmarkError, "manga");
  }

  const bookmarks = bookmarkRows ?? [];
  if (bookmarks.length === 0) return [];

  const mangaIds = bookmarks.map((row) => row.manga_id);

  const { data: mangaRows, error: mangaError } = await supabase
    .from("manga")
    .select(MANGA_CARD_SELECT)
    .in("id", mangaIds)
    .eq("publication_status", "published");

  if (mangaError) {
    throw mapCatalogueDbError(mangaError, "manga");
  }

  const rows = (mangaRows ?? []) as MangaCardQueryRow[];
  const latestChapters = await fetchLatestChapters(
    supabase,
    rows.map((row) => row.id),
  );
  const cardsByMangaId = new Map(
    rows.map((row) => [
      row.id,
      mapMangaCardRow(row, latestChapters.get(row.id) ?? null),
    ]),
  );

  const { data: progressRows, error: progressError } = await supabase
    .from("reading_progress")
    .select(
      "chapter_id, last_page_number, page_offset_ratio, completed, updated_at, chapters:chapter_id (chapter_number, manga_id)",
    )
    .eq("user_id", userId);

  if (progressError) {
    throw mapCatalogueDbError(progressError, "chapter");
  }

  const latestProgressByManga = new Map<string, PublicLibraryProgress>();
  for (const row of progressRows ?? []) {
    const chapterRef = unwrapProgressChapter(
      row.chapters as ReadingProgressChapterRef,
    );
    if (!chapterRef) continue;

    const existing = latestProgressByManga.get(chapterRef.manga_id);
    if (!existing || row.updated_at > existing.updatedAt) {
      latestProgressByManga.set(chapterRef.manga_id, {
        chapterId: row.chapter_id,
        chapterNumber: chapterRef.chapter_number,
        lastPageNumber: row.last_page_number,
        pageOffsetRatio: clampPageOffsetRatio(row.page_offset_ratio),
        completed: row.completed,
        updatedAt: row.updated_at,
      });
    }
  }

  const items: PublicLibraryItem[] = [];
  for (const bookmark of bookmarks) {
    const manga = cardsByMangaId.get(bookmark.manga_id);
    if (!manga) continue;
    items.push({
      manga,
      bookmarkedAt: bookmark.created_at,
      progress: latestProgressByManga.get(bookmark.manga_id) ?? null,
    });
  }

  return items;
}

export async function isMangaBookmarked(
  userId: string,
  mangaId: string,
): Promise<boolean> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("bookmarks")
    .select("manga_id")
    .eq("user_id", userId)
    .eq("manga_id", mangaId)
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  return Boolean(data);
}

export async function toggleBookmark(
  userId: string,
  mangaId: string,
): Promise<{ bookmarked: boolean }> {
  const supabase = createClient();

  const { data: existing, error: fetchError } = await supabase
    .from("bookmarks")
    .select("manga_id")
    .eq("user_id", userId)
    .eq("manga_id", mangaId)
    .maybeSingle();

  if (fetchError) {
    throw mapCatalogueDbError(fetchError, "manga");
  }

  if (existing) {
    const { error } = await supabase
      .from("bookmarks")
      .delete()
      .eq("user_id", userId)
      .eq("manga_id", mangaId);

    if (error) {
      throw mapCatalogueDbError(error, "manga");
    }

    return { bookmarked: false };
  }

  const { error } = await supabase
    .from("bookmarks")
    .insert({ user_id: userId, manga_id: mangaId });

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  return { bookmarked: true };
}

export async function upsertReadingProgress(
  userId: string,
  input: ReadingProgressUpsertInput,
): Promise<{
  chapterId: string;
  lastPageNumber: number;
  pageOffsetRatio: number;
  completed: boolean;
}> {
  const supabase = createClient();

  const readyPages = await listReadyChapterPages(input.chapterId);
  if (readyPages.length === 0) {
    throw catalogueValidation(
      "This chapter has no pages to track yet.",
      "chapterId",
    );
  }

  const lastPageNumber = clampPageNumber(
    input.lastPageNumber,
    readyPages.length,
  );
  const pageOffsetRatio = clampPageOffsetRatio(input.pageOffsetRatio);
  const completed =
    input.completed ||
    isReadingPositionComplete(
      lastPageNumber,
      pageOffsetRatio,
      readyPages.length,
    );

  const { error } = await supabase.from("reading_progress").upsert(
    {
      user_id: userId,
      chapter_id: input.chapterId,
      last_page_number: lastPageNumber,
      page_offset_ratio: pageOffsetRatio,
      completed,
    },
    { onConflict: "user_id,chapter_id" },
  );

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  return {
    chapterId: input.chapterId,
    lastPageNumber,
    pageOffsetRatio,
    completed,
  };
}

export async function getReadingProgressForChapter(
  userId: string,
  chapterId: string,
): Promise<PublicReadingProgress | null> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("reading_progress")
    .select(
      "chapter_id, last_page_number, page_offset_ratio, completed, updated_at, chapters:chapter_id (chapter_number, manga_id, publication_status)",
    )
    .eq("user_id", userId)
    .eq("chapter_id", chapterId)
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }
  if (!data) return null;

  const chapterRef = data.chapters as
    | {
        chapter_number: number;
        manga_id: string;
        publication_status: string;
      }
    | {
        chapter_number: number;
        manga_id: string;
        publication_status: string;
      }[]
    | null;
  const chapter = Array.isArray(chapterRef)
    ? (chapterRef[0] ?? null)
    : chapterRef;
  if (!chapter || chapter.publication_status !== "published") {
    return null;
  }

  return {
    chapterId: data.chapter_id,
    chapterNumber: chapter.chapter_number,
    lastPageNumber: data.last_page_number,
    pageOffsetRatio: clampPageOffsetRatio(data.page_offset_ratio),
    completed: data.completed,
    updatedAt: data.updated_at,
  };
}

export async function getLatestReadingProgressForManga(
  userId: string,
  mangaId: string,
): Promise<PublicReadingProgress | null> {
  const supabase = createClient();

  const { data: chapterRows, error: chaptersError } = await supabase
    .from("chapters")
    .select("id, chapter_number")
    .eq("manga_id", mangaId)
    .eq("publication_status", "published");

  if (chaptersError) {
    throw mapCatalogueDbError(chaptersError, "chapter");
  }

  const chapters = chapterRows ?? [];
  if (chapters.length === 0) return null;

  const chapterIds = chapters.map((row) => row.id);
  const chapterNumberById = new Map(
    chapters.map((row) => [row.id, row.chapter_number]),
  );

  const { data: progressRows, error: progressError } = await supabase
    .from("reading_progress")
    .select(
      "chapter_id, last_page_number, page_offset_ratio, completed, updated_at",
    )
    .eq("user_id", userId)
    .in("chapter_id", chapterIds)
    .order("updated_at", { ascending: false })
    .limit(1);

  if (progressError) {
    throw mapCatalogueDbError(progressError, "chapter");
  }

  const row = progressRows?.[0];
  if (!row) return null;

  const chapterNumber = chapterNumberById.get(row.chapter_id);
  if (chapterNumber == null) return null;

  return {
    chapterId: row.chapter_id,
    chapterNumber,
    lastPageNumber: row.last_page_number,
    pageOffsetRatio: clampPageOffsetRatio(row.page_offset_ratio),
    completed: row.completed,
    updatedAt: row.updated_at,
  };
}

/** Latest published manga by manga `published_at`, then `created_at`. */
export async function getLatestPublishedMangaSlug(): Promise<string | null> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("manga")
    .select("slug")
    .eq("publication_status", "published")
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  return data?.slug ?? null;
}

/** One random published manga slug using a server-side offset into a stable ordering. */
export async function getRandomPublishedMangaSlug(): Promise<string | null> {
  const supabase = createClient();

  const { count, error: countError } = await supabase
    .from("manga")
    .select("id", { count: "exact", head: true })
    .eq("publication_status", "published");

  if (countError) {
    throw mapCatalogueDbError(countError, "manga");
  }

  if (!count || count < 1) {
    return null;
  }

  const offset = Math.floor(Math.random() * count);

  const { data, error } = await supabase
    .from("manga")
    .select("slug")
    .eq("publication_status", "published")
    .order("id", { ascending: true })
    .range(offset, offset)
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  return data?.slug ?? null;
}
