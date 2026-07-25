import { createClient } from "@/lib/supabase/server.server";
import type { Database } from "@/types/database.generated";

import { catalogueNotFound, catalogueUnexpected } from "./catalogue.errors";
import {
  asMangaType,
  asPublicationStatus,
  asSeriesStatus,
  mapCatalogueDbError,
  mapRpcException,
} from "./catalogue.db-map";
import type {
  ChangeMangaPublicationStatusInput,
  CreateAdminMangaInput,
  CreateGenreInput,
  DeleteAdminMangaInput,
  DeleteGenreInput,
  ListAdminMangaInput,
  RenameGenreInput,
  UpdateAdminMangaInput,
} from "./catalogue.schemas";
import type {
  AdminGenre,
  AdminMangaDetail,
  AdminMangaListItem,
  AdminMangaListResult,
  AdminOverviewMetrics,
} from "./catalogue.types";

type SupabaseClient = ReturnType<typeof createClient>;

type MangaStatisticsRow =
  Database["public"]["Tables"]["manga_statistics"]["Row"];

type MangaListQueryRow = Database["public"]["Tables"]["manga"]["Row"] & {
  genres: { genre: AdminGenre | null }[] | null;
  manga_statistics: MangaStatisticsRow | MangaStatisticsRow[] | null;
  chapters: { count: number }[] | null;
  manga_covers: { id: string; is_active: boolean }[] | null;
};

const MANGA_LIST_SELECT = `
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
  chapters (count),
  manga_covers (
    id,
    is_active
  )
`;

type RpcResult = PromiseLike<{
  data: unknown;
  error: unknown;
}>;

type RpcClient = {
  rpc(fn: string, args?: Record<string, unknown>): RpcResult;
};

function callAdminRpc(
  supabase: SupabaseClient,
  fn: string,
  args: Record<string, unknown>,
): RpcResult {
  return (supabase as unknown as RpcClient).rpc(fn, args);
}

function unwrapStatistics(
  value: MangaStatisticsRow | MangaStatisticsRow[] | null | undefined,
): MangaStatisticsRow | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapGenres(
  rows: { genre: AdminGenre | null }[] | null | undefined,
): AdminGenre[] {
  return (rows ?? [])
    .map((row) => row.genre)
    .filter((genre): genre is AdminGenre => genre !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}

function embedCount(rows: { count: number }[] | null | undefined): number {
  return rows?.[0]?.count ?? 0;
}

function hasActiveCover(
  covers: { is_active: boolean }[] | null | undefined,
): boolean {
  return (covers ?? []).some((cover) => cover.is_active);
}

function resolveActiveCoverId(
  covers: { id: string; is_active: boolean }[] | null | undefined,
): string | null {
  return (covers ?? []).find((cover) => cover.is_active)?.id ?? null;
}

function formatChapterLabel(
  chapterNumber: number,
  title: string | null,
): string {
  const prefix = `Ch. ${chapterNumber}`;
  return title ? `${prefix}: ${title}` : prefix;
}

async function fetchLatestChapterLabels(
  supabase: SupabaseClient,
  mangaIds: string[],
): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  if (mangaIds.length === 0) return labels;

  const { data, error } = await supabase
    .from("chapters")
    .select("manga_id, chapter_number, title")
    .in("manga_id", mangaIds)
    .order("chapter_number", { ascending: false });

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  for (const row of data ?? []) {
    if (!labels.has(row.manga_id)) {
      labels.set(
        row.manga_id,
        formatChapterLabel(row.chapter_number, row.title),
      );
    }
  }

  for (const mangaId of mangaIds) {
    if (!labels.has(mangaId)) {
      labels.set(mangaId, "No chapters yet");
    }
  }

  return labels;
}

function mapMangaRowToListItem(
  row: MangaListQueryRow,
  latestChapterLabel: string,
): AdminMangaListItem {
  const statistics = unwrapStatistics(row.manga_statistics);

  return {
    id: row.id,
    title: row.title,
    alternativeTitles: row.alternative_titles,
    slug: row.slug,
    synopsis: row.synopsis,
    author: row.author,
    artist: row.artist,
    serialization: row.serialization,
    mangaType: asMangaType(row.manga_type),
    seriesStatus: asSeriesStatus(row.series_status),
    publicationStatus: asPublicationStatus(row.publication_status),
    releaseYear: row.release_year,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    genres: mapGenres(row.genres),
    hasActiveCover: hasActiveCover(row.manga_covers),
    activeCoverId: resolveActiveCoverId(row.manga_covers),
    publishedChapterCount: statistics?.published_chapter_count ?? 0,
    totalChapterCount: embedCount(row.chapters),
    ratingAverage: statistics?.rating_average ?? 0,
    ratingCount: statistics?.rating_count ?? 0,
    bookmarkCount: statistics?.bookmark_count ?? 0,
    latestChapterLabel,
  };
}

function mapMangaRowToDetail(
  row: MangaListQueryRow,
  latestChapterLabel: string,
): AdminMangaDetail {
  return {
    ...mapMangaRowToListItem(row, latestChapterLabel),
    genreIds: mapGenres(row.genres).map((genre) => genre.id),
  };
}

function applyMangaListFilters(
  query: ReturnType<SupabaseClient["from"]>,
  input: ListAdminMangaInput,
  mangaIdsForGenre: string[] | null,
) {
  let filtered = query;

  if (mangaIdsForGenre !== null) {
    if (mangaIdsForGenre.length === 0) {
      filtered = filtered.eq("id", "00000000-0000-0000-0000-000000000000");
    } else {
      filtered = filtered.in("id", mangaIdsForGenre);
    }
  }

  const trimmedQuery = input.query.trim();
  if (trimmedQuery) {
    const pattern = `%${trimmedQuery}%`;
    filtered = filtered.or(`title.ilike.${pattern},slug.ilike.${pattern}`);
  }

  if (input.publicationStatus) {
    filtered = filtered.eq("publication_status", input.publicationStatus);
  }

  if (input.mangaType) {
    filtered = filtered.eq("manga_type", input.mangaType);
  }

  if (input.seriesStatus) {
    filtered = filtered.eq("series_status", input.seriesStatus);
  }

  return filtered;
}

function applyMangaListSort(
  query: ReturnType<SupabaseClient["from"]>,
  sort: ListAdminMangaInput["sort"],
) {
  switch (sort) {
    case "created_at":
      return query.order("created_at", { ascending: false });
    case "title":
      return query.order("title", { ascending: true });
    case "updated_at":
    default:
      return query.order("updated_at", { ascending: false });
  }
}

async function resolveGenreFilterMangaIds(
  supabase: SupabaseClient,
  genreId: number | null | undefined,
): Promise<string[] | null> {
  if (genreId == null) return null;

  const { data, error } = await supabase
    .from("manga_genres")
    .select("manga_id")
    .eq("genre_id", genreId);

  if (error) {
    throw mapCatalogueDbError(error, "genre");
  }

  return (data ?? []).map((row) => row.manga_id);
}

function mangaWriteRpcParams(
  input: CreateAdminMangaInput | UpdateAdminMangaInput,
) {
  return {
    p_slug: input.slug,
    p_title: input.title,
    p_alternative_titles: input.alternativeTitles,
    p_synopsis: input.synopsis,
    p_author: input.author,
    p_artist: input.artist,
    p_serialization: input.serialization,
    p_manga_type: input.mangaType,
    p_series_status: input.seriesStatus,
    p_publication_status: input.publicationStatus,
    p_release_year: input.releaseYear,
    p_published_at: input.publishedAt ?? null,
    p_genre_ids: input.genreIds,
  };
}

export async function listAdminManga(
  input: ListAdminMangaInput,
): Promise<AdminMangaListResult> {
  const supabase = createClient();
  const genreMangaIds = await resolveGenreFilterMangaIds(
    supabase,
    input.genreId,
  );

  const from = (input.page - 1) * input.pageSize;
  const to = from + input.pageSize - 1;

  let query = supabase
    .from("manga")
    .select(MANGA_LIST_SELECT, { count: "exact" });
  query = applyMangaListFilters(query, input, genreMangaIds);
  query = applyMangaListSort(query, input.sort);

  const { data, error, count } = await query.range(from, to);

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  const rows = (data ?? []) as MangaListQueryRow[];
  const latestLabels = await fetchLatestChapterLabels(
    supabase,
    rows.map((row) => row.id),
  );

  return {
    items: rows.map((row) =>
      mapMangaRowToListItem(row, latestLabels.get(row.id) ?? "No chapters yet"),
    ),
    total: count ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  };
}

export async function getAdminManga(id: string): Promise<AdminMangaDetail> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("manga")
    .select(MANGA_LIST_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "manga");
  }

  if (!data) {
    throw catalogueNotFound();
  }

  const row = data as MangaListQueryRow;
  const latestLabels = await fetchLatestChapterLabels(supabase, [row.id]);

  return mapMangaRowToDetail(
    row,
    latestLabels.get(row.id) ?? "No chapters yet",
  );
}

export async function createAdminManga(
  input: CreateAdminMangaInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data, error } = await callAdminRpc(
    supabase,
    "admin_create_manga_with_genres",
    mangaWriteRpcParams(input),
  );

  if (error) {
    throw mapRpcException(error, "manga");
  }

  if (typeof data !== "string") {
    throw catalogueUnexpected();
  }

  return { id: data };
}

export async function updateAdminManga(
  input: UpdateAdminMangaInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data, error } = await callAdminRpc(
    supabase,
    "admin_update_manga_with_genres",
    {
      p_manga_id: input.id,
      ...mangaWriteRpcParams(input),
    },
  );

  if (error) {
    throw mapRpcException(error, "manga");
  }

  if (typeof data !== "string") {
    throw catalogueUnexpected();
  }

  return { id: data };
}

export async function changeMangaPublicationStatus(
  input: ChangeMangaPublicationStatusInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data: existing, error: fetchError } = await supabase
    .from("manga")
    .select("id, publication_status, published_at")
    .eq("id", input.id)
    .maybeSingle();

  if (fetchError) {
    throw mapCatalogueDbError(fetchError, "manga");
  }

  if (!existing) {
    throw catalogueNotFound();
  }

  let publishedAt: string | null = existing.published_at;
  if (input.publicationStatus === "published") {
    publishedAt =
      input.publishedAt ?? existing.published_at ?? new Date().toISOString();
  } else {
    publishedAt = null;
  }

  const { error: updateError } = await supabase
    .from("manga")
    .update({
      publication_status: input.publicationStatus,
      published_at: publishedAt,
    })
    .eq("id", input.id);

  if (updateError) {
    throw mapCatalogueDbError(updateError, "manga");
  }

  return { id: input.id };
}

export async function deleteAdminManga(
  input: DeleteAdminMangaInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data, error } = await callAdminRpc(
    supabase,
    "admin_delete_manga_safe",
    {
      p_manga_id: input.id,
      p_confirmation_title: input.confirmationTitle,
    },
  );

  if (error) {
    throw mapRpcException(error, "manga");
  }

  const payload = data as { id?: string } | null;
  if (!payload?.id) {
    throw catalogueUnexpected();
  }

  return { id: payload.id };
}

export async function listGenres(): Promise<AdminGenre[]> {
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

export async function createGenre(
  input: CreateGenreInput,
): Promise<AdminGenre> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("genres")
    .insert({
      name: input.name,
      slug: input.slug,
    })
    .select("id, slug, name")
    .single();

  if (error) {
    throw mapCatalogueDbError(error, "genre");
  }

  return data;
}

export async function renameGenre(
  input: RenameGenreInput,
): Promise<AdminGenre> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("genres")
    .update({ name: input.name })
    .eq("id", input.id)
    .select("id, slug, name")
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "genre");
  }

  if (!data) {
    throw catalogueNotFound();
  }

  return data;
}

export async function deleteUnusedGenre(
  input: DeleteGenreInput,
): Promise<{ id: number }> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("genres")
    .delete()
    .eq("id", input.id)
    .select("id")
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "genre");
  }

  if (!data) {
    throw catalogueNotFound();
  }

  return { id: data.id };
}

export async function getAdminOverviewMetrics(): Promise<AdminOverviewMetrics> {
  const supabase = createClient();

  const [
    totalMangaResult,
    publishedMangaResult,
    draftMangaResult,
    archivedMangaResult,
    publishedChaptersResult,
    draftChaptersResult,
    recentMangaResult,
  ] = await Promise.all([
    supabase.from("manga").select("*", { count: "exact", head: true }),
    supabase
      .from("manga")
      .select("*", { count: "exact", head: true })
      .eq("publication_status", "published"),
    supabase
      .from("manga")
      .select("*", { count: "exact", head: true })
      .eq("publication_status", "draft"),
    supabase
      .from("manga")
      .select("*", { count: "exact", head: true })
      .eq("publication_status", "archived"),
    supabase
      .from("chapters")
      .select("*", { count: "exact", head: true })
      .eq("publication_status", "published"),
    supabase
      .from("chapters")
      .select("*", { count: "exact", head: true })
      .eq("publication_status", "draft"),
    listAdminManga({
      query: "",
      publicationStatus: null,
      mangaType: null,
      seriesStatus: null,
      genreId: null,
      sort: "updated_at",
      page: 1,
      pageSize: 5,
    }),
  ]);

  const countErrors = [
    totalMangaResult.error,
    publishedMangaResult.error,
    draftMangaResult.error,
    archivedMangaResult.error,
    publishedChaptersResult.error,
    draftChaptersResult.error,
  ].filter(Boolean);

  if (countErrors.length > 0) {
    throw mapCatalogueDbError(countErrors[0], "generic");
  }

  return {
    totalManga: totalMangaResult.count ?? 0,
    publishedManga: publishedMangaResult.count ?? 0,
    draftManga: draftMangaResult.count ?? 0,
    archivedManga: archivedMangaResult.count ?? 0,
    publishedChapters: publishedChaptersResult.count ?? 0,
    draftChapters: draftChaptersResult.count ?? 0,
    recentManga: recentMangaResult.items,
  };
}
