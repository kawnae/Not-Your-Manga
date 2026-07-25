import { createClient } from "@/lib/supabase/server.server";
import type { Database } from "@/types/database.generated";

import {
  asPublicationStatus,
  mapCatalogueDbError,
  mapRpcException,
} from "@/features/admin/catalogue/catalogue.db-map";
import {
  catalogueNotFound,
  catalogueUnexpected,
  parentNotPublishedError,
} from "@/features/admin/chapters/chapter.errors";
import type { PublicationStatus } from "@/features/manga/schema";

import type {
  ChangeChapterPublicationStatusInput,
  CreateAdminChapterInput,
  DeleteAdminChapterInput,
  ListAdminChaptersInput,
  UpdateAdminChapterInput,
} from "./chapter.schemas";
import type {
  AdminChapterDetail,
  AdminChapterListItem,
  AdminChapterListResult,
} from "./chapter.types";

type SupabaseClient = ReturnType<typeof createClient>;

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

type ChapterListQueryRow = Database["public"]["Tables"]["chapters"]["Row"] & {
  manga:
    | {
        title: string;
        publication_status: string;
      }
    | {
        title: string;
        publication_status: string;
      }[]
    | null;
  chapter_pages: { count: number }[] | null;
};

const CHAPTER_LIST_SELECT = `
  id,
  manga_id,
  chapter_number,
  title,
  volume_number,
  publication_status,
  published_at,
  created_at,
  updated_at,
  manga:manga_id (
    title,
    publication_status
  ),
  chapter_pages (count)
`;

function unwrapManga(
  value: ChapterListQueryRow["manga"],
): { title: string; publication_status: string } | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function embedCount(rows: { count: number }[] | null | undefined): number {
  return rows?.[0]?.count ?? 0;
}

function mapChapterRow(row: ChapterListQueryRow): AdminChapterListItem {
  const manga = unwrapManga(row.manga);

  if (!manga) {
    throw catalogueUnexpected();
  }

  return {
    id: row.id,
    mangaId: row.manga_id,
    mangaTitle: manga.title,
    mangaPublicationStatus: asPublicationStatus(manga.publication_status),
    chapterNumber: row.chapter_number,
    title: row.title,
    volumeNumber: row.volume_number,
    publicationStatus: asPublicationStatus(row.publication_status),
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    pageCount: embedCount(row.chapter_pages),
  };
}

function applyChapterListFilters(
  query: ReturnType<SupabaseClient["from"]>,
  input: ListAdminChaptersInput,
) {
  let filtered = query;

  const trimmedQuery = input.query.trim();
  if (trimmedQuery) {
    const pattern = `%${trimmedQuery}%`;
    filtered = filtered.or(
      `title.ilike.${pattern},manga.title.ilike.${pattern}`,
    );
  }

  if (input.mangaId) {
    filtered = filtered.eq("manga_id", input.mangaId);
  }

  if (input.publicationStatus) {
    filtered = filtered.eq("publication_status", input.publicationStatus);
  }

  return filtered;
}

function applyChapterListSort(
  query: ReturnType<SupabaseClient["from"]>,
  sort: ListAdminChaptersInput["sort"],
) {
  switch (sort) {
    case "chapter_number":
      return query.order("chapter_number", { ascending: false });
    case "created_at":
      return query.order("created_at", { ascending: false });
    case "updated_at":
    default:
      return query.order("updated_at", { ascending: false });
  }
}

async function assertParentMangaPublished(
  supabase: SupabaseClient,
  mangaId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from("manga")
    .select("publication_status")
    .eq("id", mangaId)
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  if (!data) {
    throw catalogueNotFound();
  }

  if (data.publication_status !== "published") {
    throw parentNotPublishedError();
  }
}

function resolveChapterPublishedAt(
  nextStatus: PublicationStatus,
  existingStatus: string,
  existingPublishedAt: string | null,
  suppliedPublishedAt: string | null | undefined,
): string | null {
  if (nextStatus !== "published") {
    return null;
  }

  if (existingStatus !== "published") {
    return suppliedPublishedAt ?? new Date().toISOString();
  }

  return suppliedPublishedAt ?? existingPublishedAt;
}

export async function listAdminChapters(
  input: ListAdminChaptersInput,
): Promise<AdminChapterListResult> {
  const supabase = createClient();
  const from = (input.page - 1) * input.pageSize;
  const to = from + input.pageSize - 1;

  let query = supabase
    .from("chapters")
    .select(CHAPTER_LIST_SELECT, { count: "exact" });
  query = applyChapterListFilters(query, input);
  query = applyChapterListSort(query, input.sort);

  const { data, error, count } = await query.range(from, to);

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  return {
    items: ((data ?? []) as ChapterListQueryRow[]).map(mapChapterRow),
    total: count ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  };
}

export async function getAdminChapter(id: string): Promise<AdminChapterDetail> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("chapters")
    .select(CHAPTER_LIST_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  if (!data) {
    throw catalogueNotFound();
  }

  return mapChapterRow(data as ChapterListQueryRow);
}

export async function createAdminChapter(
  input: CreateAdminChapterInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  if (input.publicationStatus === "published") {
    await assertParentMangaPublished(supabase, input.mangaId);
  }

  const publishedAt = resolveChapterPublishedAt(
    input.publicationStatus,
    "draft",
    null,
    input.publishedAt,
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("chapters")
    .insert({
      manga_id: input.mangaId,
      chapter_number: input.chapterNumber,
      title: input.title,
      volume_number: input.volumeNumber,
      publication_status: input.publicationStatus,
      published_at: publishedAt,
      created_by: user?.id ?? null,
    })
    .select("id")
    .single();

  if (error) {
    throw mapCatalogueDbError(error, "chapter");
  }

  return { id: data.id };
}

export async function updateAdminChapter(
  input: UpdateAdminChapterInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data: existing, error: fetchError } = await supabase
    .from("chapters")
    .select("id, manga_id, publication_status, published_at")
    .eq("id", input.id)
    .maybeSingle();

  if (fetchError) {
    throw mapCatalogueDbError(fetchError, "chapter");
  }

  if (!existing) {
    throw catalogueNotFound();
  }

  if (input.publicationStatus === "published") {
    await assertParentMangaPublished(supabase, input.mangaId);
  }

  const publishedAt = resolveChapterPublishedAt(
    input.publicationStatus,
    existing.publication_status,
    existing.published_at,
    input.publishedAt,
  );

  const { error: updateError } = await supabase
    .from("chapters")
    .update({
      manga_id: input.mangaId,
      chapter_number: input.chapterNumber,
      title: input.title,
      volume_number: input.volumeNumber,
      publication_status: input.publicationStatus,
      published_at: publishedAt,
    })
    .eq("id", input.id);

  if (updateError) {
    throw mapCatalogueDbError(updateError, "chapter");
  }

  return { id: input.id };
}

export async function changeChapterPublicationStatus(
  input: ChangeChapterPublicationStatusInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data: existing, error: fetchError } = await supabase
    .from("chapters")
    .select("id, manga_id, publication_status, published_at")
    .eq("id", input.id)
    .maybeSingle();

  if (fetchError) {
    throw mapCatalogueDbError(fetchError, "chapter");
  }

  if (!existing) {
    throw catalogueNotFound();
  }

  if (input.publicationStatus === "published") {
    await assertParentMangaPublished(supabase, existing.manga_id);
  }

  const publishedAt = resolveChapterPublishedAt(
    input.publicationStatus,
    existing.publication_status,
    existing.published_at,
    input.publishedAt,
  );

  const { error: updateError } = await supabase
    .from("chapters")
    .update({
      publication_status: input.publicationStatus,
      published_at: publishedAt,
    })
    .eq("id", input.id);

  if (updateError) {
    throw mapCatalogueDbError(updateError, "chapter");
  }

  return { id: input.id };
}

export async function deleteAdminChapter(
  input: DeleteAdminChapterInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data, error } = await callAdminRpc(
    supabase,
    "admin_delete_chapter_safe",
    { p_chapter_id: input.id },
  );

  if (error) {
    throw mapRpcException(error, "chapter");
  }

  const payload = data as { id?: string } | null;
  if (!payload?.id) {
    throw catalogueUnexpected();
  }

  return { id: payload.id };
}
