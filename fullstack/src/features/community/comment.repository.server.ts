/**
 * Public comment repository — SSR publishable client + RLS.
 * Never returns hidden / removed / deleted comments in the public list.
 */

import { createClient } from "@/lib/supabase/server.server";

import {
  commentUnavailable,
  commentUnexpected,
  commentValidation,
} from "./comment.errors.ts";
import { REPORT_DUPLICATE_MESSAGE } from "./comment.messages.ts";
import { applyOwnOpenReports } from "./comment-reporting.ts";
import type {
  CommentCreateInput,
  CommentEditInput,
  CommentReportCreateInput,
  ListCommentsInput,
} from "./comment.schemas.ts";
import type { CommentStatus } from "./comment.schemas.ts";
import type {
  CommentListResult,
  OwnLibraryComment,
  OwnLibraryCommentListResult,
  OwnReportStatus,
  PublicComment,
} from "./comment.types.ts";
import { communityFrom } from "./community-db.server.ts";

type ProfileEmbed = {
  username: string | null;
} | null;

type MangaEmbed = {
  title: string;
  slug: string;
} | null;

type ChapterEmbed = {
  chapter_number: number;
  manga_id: string;
  manga: MangaEmbed | MangaEmbed[];
} | null;

type CommentRow = {
  id: string;
  body: string;
  is_spoiler: boolean;
  manga_id: string | null;
  chapter_id: string | null;
  created_at: string;
  updated_at: string;
  edited_at: string | null;
  status: string;
  user_id: string;
  author: ProfileEmbed | ProfileEmbed[];
};

type OwnCommentRow = {
  id: string;
  body: string;
  is_spoiler: boolean;
  manga_id: string | null;
  chapter_id: string | null;
  created_at: string;
  manga: MangaEmbed | MangaEmbed[];
  chapter: ChapterEmbed | ChapterEmbed[];
};

const COMMENT_SELECT = `
  id,
  body,
  is_spoiler,
  manga_id,
  chapter_id,
  created_at,
  updated_at,
  edited_at,
  status,
  user_id,
  author:profiles!comments_user_id_fkey (
    username
  )
`;

const OWN_COMMENT_SELECT = `
  id,
  body,
  is_spoiler,
  manga_id,
  chapter_id,
  created_at,
  manga:manga_id (
    title,
    slug
  ),
  chapter:chapter_id (
    chapter_number,
    manga_id,
    manga:manga_id (
      title,
      slug
    )
  )
`;

function unwrapProfile(
  value: ProfileEmbed | ProfileEmbed[] | undefined,
): ProfileEmbed {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function mapOwnComment(row: OwnCommentRow): OwnLibraryComment {
  const mangaDirect = unwrapOne(row.manga);
  const chapter = unwrapOne(row.chapter);
  const mangaFromChapter = unwrapOne(chapter?.manga ?? null);
  const manga = mangaDirect ?? mangaFromChapter;

  return {
    id: row.id,
    body: row.body,
    isSpoiler: row.is_spoiler,
    createdAt: row.created_at,
    mangaTitle: manga?.title ?? null,
    mangaSlug: manga?.slug ?? null,
    chapterNumber: chapter?.chapter_number ?? null,
  };
}

function mapComment(
  row: CommentRow,
  viewerId: string | null,
  hasOpenReport = false,
): PublicComment {
  const author = unwrapProfile(row.author);
  return {
    id: row.id,
    body: row.body,
    isSpoiler: row.is_spoiler,
    mangaId: row.manga_id,
    chapterId: row.chapter_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    editedAt: row.edited_at,
    status: row.status as CommentStatus,
    author: {
      id: row.user_id,
      username: author?.username ?? null,
    },
    isOwn: viewerId != null && row.user_id === viewerId,
    hasOpenReport,
  };
}

function unavailableFromError(
  error: { message: string; code?: string } | null,
) {
  if (!error) return commentUnexpected();
  const message = error.message.toUpperCase();
  if (
    message.includes("COMMENT_MODERATION_LOCKED") ||
    message.includes("COMMENT_NOT_EDITABLE") ||
    message.includes("42501") ||
    error.code === "42501"
  ) {
    return commentUnavailable();
  }
  return commentUnavailable();
}

export async function listComments(
  input: ListCommentsInput,
  viewerId: string | null,
): Promise<CommentListResult> {
  const supabase = createClient();
  const limit = input.limit ?? 20;

  let query = communityFrom(supabase, "comments")
    .select(COMMENT_SELECT)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (input.mangaId) {
    query = query.eq("manga_id", input.mangaId).is("chapter_id", null);
  } else if (input.chapterId) {
    query = query.eq("chapter_id", input.chapterId).is("manga_id", null);
  }

  if (input.cursor) {
    // Keyset: (created_at, id) < cursor in desc order.
    query = query.or(
      `created_at.lt.${input.cursor.createdAt},and(created_at.eq.${input.cursor.createdAt},id.lt.${input.cursor.id})`,
    );
  }

  const { data, error } = await query;
  if (error) {
    throw commentUnavailable();
  }

  const rows = (data as CommentRow[] | null) ?? [];
  const page = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  const last = page[page.length - 1];

  let openReportByCommentId = new Map<string, boolean>();
  if (viewerId && page.length > 0) {
    const commentIds = page.map((row) => row.id);
    const { data: reportRows, error: reportError } = await communityFrom(
      supabase,
      "comment_reports",
    )
      .select("comment_id")
      .eq("reporter_user_id", viewerId)
      .in("comment_id", commentIds)
      .in("status", ["open", "reviewing"]);

    if (reportError) {
      throw commentUnavailable();
    }

    const openIds =
      (reportRows as { comment_id: string }[] | null)?.map(
        (row) => row.comment_id,
      ) ?? [];
    openReportByCommentId = applyOwnOpenReports(commentIds, openIds);
  }

  return {
    items: page.map((row) =>
      mapComment(row, viewerId, openReportByCommentId.get(row.id) ?? false),
    ),
    nextCursor:
      hasMore && last ? { createdAt: last.created_at, id: last.id } : null,
  };
}

/** Visible comments authored by the signed-in user (library profile). */
export async function listOwnComments(
  userId: string,
  limit = 50,
): Promise<OwnLibraryCommentListResult> {
  const supabase = createClient();
  const safeLimit = Math.min(Math.max(limit, 1), 50);

  const { data, error, count } = await communityFrom(supabase, "comments")
    .select(OWN_COMMENT_SELECT, { count: "exact" })
    .eq("user_id", userId)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(safeLimit);

  if (error) {
    throw commentUnavailable();
  }

  const rows = (data as OwnCommentRow[] | null) ?? [];
  return {
    items: rows.map(mapOwnComment),
    total: typeof count === "number" ? count : rows.length,
  };
}

export async function createComment(
  userId: string,
  input: CommentCreateInput,
): Promise<PublicComment> {
  const supabase = createClient();
  const insert = {
    body: input.body,
    is_spoiler: input.isSpoiler,
    manga_id: input.mangaId ?? null,
    chapter_id: input.chapterId ?? null,
    user_id: userId,
    status: "visible",
  };

  const { data, error } = await communityFrom(supabase, "comments")
    .insert(insert)
    .select(COMMENT_SELECT)
    .single();

  if (error || !data) {
    throw unavailableFromError(error);
  }

  return mapComment(data as CommentRow, userId);
}

export async function updateOwnComment(
  userId: string,
  input: CommentEditInput,
): Promise<PublicComment> {
  const supabase = createClient();
  const { data, error } = await communityFrom(supabase, "comments")
    .update({
      body: input.body,
      is_spoiler: input.isSpoiler,
      edited_at: new Date().toISOString(),
    })
    .eq("id", input.commentId)
    .eq("user_id", userId)
    .eq("status", "visible")
    .select(COMMENT_SELECT)
    .maybeSingle();

  if (error) {
    throw unavailableFromError(error);
  }
  if (!data) {
    throw commentUnavailable();
  }

  return mapComment(data as CommentRow, userId);
}

export async function deleteOwnComment(
  userId: string,
  commentId: string,
): Promise<{ id: string }> {
  const supabase = createClient();
  const { data, error } = await communityFrom(supabase, "comments")
    .update({
      status: "deleted_by_user",
      deleted_at: new Date().toISOString(),
    })
    .eq("id", commentId)
    .eq("user_id", userId)
    .eq("status", "visible")
    .select("id")
    .maybeSingle();

  if (error) {
    throw unavailableFromError(error);
  }
  if (!data) {
    throw commentUnavailable();
  }

  return { id: (data as { id: string }).id };
}

export async function reportComment(
  userId: string,
  input: CommentReportCreateInput,
): Promise<{ id: string }> {
  const supabase = createClient();

  const { data: target, error: targetError } = await communityFrom(
    supabase,
    "comments",
  )
    .select("id, user_id, status")
    .eq("id", input.commentId)
    .eq("status", "visible")
    .maybeSingle();

  if (targetError || !target) {
    throw commentUnavailable();
  }

  const targetRow = target as { id: string; user_id: string; status: string };
  if (targetRow.user_id === userId) {
    throw commentValidation("You cannot report your own comment.");
  }

  const { data, error } = await communityFrom(supabase, "comment_reports")
    .insert({
      comment_id: input.commentId,
      reporter_user_id: userId,
      reason: input.reason,
      details: input.details,
      status: "open",
    })
    .select("id")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      throw commentValidation(REPORT_DUPLICATE_MESSAGE);
    }
    throw commentUnavailable();
  }

  return { id: (data as { id: string }).id };
}

export async function getOwnReportStatus(
  userId: string,
  commentId: string,
): Promise<OwnReportStatus> {
  const supabase = createClient();
  const { data, error } = await communityFrom(supabase, "comment_reports")
    .select("status, reason")
    .eq("comment_id", commentId)
    .eq("reporter_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) {
    throw commentUnavailable();
  }

  const rows = (data as { status: string; reason: string }[] | null) ?? [];
  const latest = rows[0];
  if (!latest) {
    return {
      commentId,
      hasOpenReport: false,
      latestStatus: null,
      latestReason: null,
    };
  }

  return {
    commentId,
    hasOpenReport: latest.status === "open" || latest.status === "reviewing",
    latestStatus: latest.status as OwnReportStatus["latestStatus"],
    latestReason: latest.reason as OwnReportStatus["latestReason"],
  };
}
