/**
 * Admin moderation repository — AAL2 admin SSR client + INVOKER RPCs.
 */

import { createAdminClient } from "@/lib/supabase/admin.server";
import { createClient } from "@/lib/supabase/server.server";
import { getRequestId } from "@/lib/security/request-context.server";
import { safeLog } from "@/lib/security/logger.server";

import { applyPermanentAuthBan, clearAuthBan } from "./auth-ban.server.ts";
import {
  moderationUnavailable,
  moderationUnexpected,
  moderationValidation,
} from "./moderation.errors.ts";
import { SUSPENSION_ERROR } from "./suspension-datetime.ts";
import type {
  AdminModerateCommentInput,
  AdminResolveReportInput,
  AdminSetUserModerationInput,
  ListAdminCommentsInput,
  ListAdminReportsInput,
  ListAdminUsersInput,
  ListModerationAuditInput,
} from "./moderation.schemas.ts";
import type {
  AdminCommentListItem,
  AdminCommentListResult,
  AdminReportListItem,
  AdminReportListResult,
  AdminUserDetail,
  AdminUserListItem,
  AdminUserListResult,
  ModerationAuditItem,
  ModerationAuditListResult,
} from "./moderation.types.ts";
import type {
  CommentStatus,
  ReportReason,
  ReportStatus,
} from "./comment.schemas.ts";
import type {
  ModerationActionType,
  ResolutionCode,
  UserModerationStatus,
} from "./moderation.schemas.ts";
import { communityFrom, communityRpc } from "./community-db.server.ts";

function mapRpcError(error: { message: string } | null): never {
  const text = (error?.message ?? "").toLowerCase();
  if (text.includes("internal_note_required")) {
    throw moderationValidation("Internal note is required (min 3 characters).");
  }
  if (text.includes("cannot_moderate_self")) {
    throw moderationValidation("You cannot moderate your own account.");
  }
  if (text.includes("cannot_moderate_admin")) {
    throw moderationValidation(
      "Administrator accounts cannot be moderated here.",
    );
  }
  if (text.includes("invalid_suspension_window")) {
    throw moderationValidation(SUSPENSION_ERROR.past);
  }
  if (text.includes("invalid_action")) {
    throw moderationValidation("Invalid moderation action.");
  }
  if (
    text.includes("unavailable") ||
    text.includes("p0002") ||
    text.includes("not found")
  ) {
    throw moderationUnavailable();
  }
  if (text.includes("forbidden") || text.includes("42501")) {
    throw moderationUnavailable();
  }
  throw moderationUnexpected();
}

function initialFrom(username: string | null, displayName: string | null) {
  const source = (displayName || username || "?").trim();
  return source.charAt(0).toUpperCase() || "?";
}

export async function countOpenReports(): Promise<number> {
  const supabase = createClient();
  const { count, error } = await communityFrom(supabase, "comment_reports")
    .select("id", { count: "exact", head: true })
    .in("status", ["open", "reviewing"]);

  if (error) throw moderationUnexpected();
  return count ?? 0;
}

export async function listAdminReports(
  input: ListAdminReportsInput,
): Promise<AdminReportListResult> {
  const supabase = createClient();
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = communityFrom(supabase, "comment_reports")
    .select(
      `
      id,
      comment_id,
      reason,
      details,
      status,
      resolution_code,
      created_at,
      reviewed_at,
      reporter:profiles!comment_reports_reporter_user_id_fkey ( username ),
      comment:comments!comment_reports_comment_id_fkey (
        id,
        body,
        status,
        manga_id,
        chapter_id,
        user_id,
        author:profiles!comments_user_id_fkey ( username )
      )
    `,
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (input.status) query = query.eq("status", input.status);
  if (input.reason) query = query.eq("reason", input.reason);

  const { data, error, count } = await query;
  if (error) throw moderationUnexpected();

  type Row = {
    id: string;
    comment_id: string;
    reason: string;
    details: string | null;
    status: string;
    resolution_code: string | null;
    created_at: string;
    reviewed_at: string | null;
    reporter:
      { username: string | null } | { username: string | null }[] | null;
    comment:
      | {
          id: string;
          body: string;
          status: string;
          manga_id: string | null;
          chapter_id: string | null;
          user_id: string;
          author:
            { username: string | null } | { username: string | null }[] | null;
        }
      | null
      | Array<{
          id: string;
          body: string;
          status: string;
          manga_id: string | null;
          chapter_id: string | null;
          user_id: string;
          author:
            { username: string | null } | { username: string | null }[] | null;
        }>;
  };

  const rows = (data as Row[] | null) ?? [];
  const items: AdminReportListItem[] = rows.map((row) => {
    const comment = Array.isArray(row.comment) ? row.comment[0] : row.comment;
    const reporter = Array.isArray(row.reporter)
      ? row.reporter[0]
      : row.reporter;
    const author = comment
      ? Array.isArray(comment.author)
        ? comment.author[0]
        : comment.author
      : null;

    return {
      id: row.id,
      commentId: row.comment_id,
      commentBody: comment?.body ?? "",
      commentStatus: (comment?.status ?? "visible") as CommentStatus,
      reason: row.reason as ReportReason,
      details: row.details,
      status: row.status as ReportStatus,
      resolutionCode: (row.resolution_code as ResolutionCode | null) ?? null,
      reporterUsername: reporter?.username ?? null,
      authorUserId: comment?.user_id ?? "",
      authorUsername: author?.username ?? null,
      mangaId: comment?.manga_id ?? null,
      chapterId: comment?.chapter_id ?? null,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    };
  });

  let filtered = items;
  if (input.search?.trim()) {
    const q = input.search.trim().toLowerCase();
    filtered = items.filter(
      (item) =>
        item.commentBody.toLowerCase().includes(q) ||
        item.authorUsername?.toLowerCase().includes(q) ||
        item.reporterUsername?.toLowerCase().includes(q),
    );
  }

  return {
    items: filtered,
    total: count ?? filtered.length,
    page,
    pageSize,
  };
}

export async function listAdminComments(
  input: ListAdminCommentsInput,
): Promise<AdminCommentListResult> {
  const supabase = createClient();
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = communityFrom(supabase, "comments")
    .select(
      `
      id,
      body,
      status,
      is_spoiler,
      manga_id,
      chapter_id,
      created_at,
      moderated_at,
      moderation_reason,
      user_id,
      author:profiles!comments_user_id_fkey ( username, display_name ),
      manga:manga!comments_manga_id_fkey ( title )
    `,
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (input.status) query = query.eq("status", input.status);
  if (input.search?.trim()) {
    query = query.ilike("body", `%${input.search.trim()}%`);
  }

  const { data, error, count } = await query;
  if (error) throw moderationUnexpected();

  type Row = {
    id: string;
    body: string;
    status: string;
    is_spoiler: boolean;
    manga_id: string | null;
    chapter_id: string | null;
    created_at: string;
    moderated_at: string | null;
    moderation_reason: string | null;
    user_id: string;
    author:
      | { username: string | null; display_name: string | null }
      | { username: string | null; display_name: string | null }[]
      | null;
    manga: { title: string } | { title: string }[] | null;
  };

  const rows = (data as Row[] | null) ?? [];
  const commentIds = rows.map((r) => r.id);

  const reportCounts = new Map<string, { total: number; open: number }>();
  if (commentIds.length > 0) {
    const { data: reports } = await communityFrom(supabase, "comment_reports")
      .select("comment_id, status")
      .in("comment_id", commentIds);

    for (const report of (reports as
      { comment_id: string; status: string }[] | null) ?? []) {
      const entry = reportCounts.get(report.comment_id) ?? {
        total: 0,
        open: 0,
      };
      entry.total += 1;
      if (report.status === "open" || report.status === "reviewing") {
        entry.open += 1;
      }
      reportCounts.set(report.comment_id, entry);
    }
  }

  const items: AdminCommentListItem[] = rows.map((row) => {
    const author = Array.isArray(row.author) ? row.author[0] : row.author;
    const manga = Array.isArray(row.manga) ? row.manga[0] : row.manga;
    const counts = reportCounts.get(row.id) ?? { total: 0, open: 0 };
    return {
      id: row.id,
      body: row.body,
      status: row.status as CommentStatus,
      isSpoiler: row.is_spoiler,
      authorUserId: row.user_id,
      authorUsername: author?.username ?? null,
      authorDisplayName: author?.display_name ?? null,
      mangaId: row.manga_id,
      chapterId: row.chapter_id,
      mangaTitle: manga?.title ?? null,
      reportCount: counts.total,
      openReportCount: counts.open,
      createdAt: row.created_at,
      moderatedAt: row.moderated_at,
      moderationReason: row.moderation_reason,
    };
  });

  return {
    items,
    total: count ?? items.length,
    page,
    pageSize,
  };
}

export async function listAdminUsers(
  input: ListAdminUsersInput,
): Promise<AdminUserListResult> {
  const supabase = createClient();
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = communityFrom(supabase, "profiles")
    .select(
      `
      id,
      username,
      display_name,
      created_at
    `,
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (input.search?.trim()) {
    const q = input.search.trim();
    query = query.or(`username.ilike.%${q}%,display_name.ilike.%${q}%`);
  }

  const { data, error, count } = await query;
  if (error) throw moderationUnexpected();

  type ProfileRow = {
    id: string;
    username: string | null;
    display_name: string | null;
    created_at: string;
  };

  const profiles = (data as ProfileRow[] | null) ?? [];
  const userIds = profiles.map((p) => p.id);

  const roles = new Map<string, "admin" | "user">();
  const moderation = new Map<
    string,
    {
      status: UserModerationStatus;
      suspended_until: string | null;
      reason_code: string | null;
      updated_at: string;
    }
  >();
  const commentCounts = new Map<string, number>();
  const openReportAgainst = new Map<string, number>();

  if (userIds.length > 0) {
    const [rolesRes, modRes, commentsRes] = await Promise.all([
      communityFrom(supabase, "user_roles")
        .select("user_id, role")
        .in("user_id", userIds)
        .eq("role", "admin"),
      communityFrom(supabase, "user_moderation_status")
        .select("user_id, status, suspended_until, reason_code, updated_at")
        .in("user_id", userIds),
      communityFrom(supabase, "comments")
        .select("user_id")
        .in("user_id", userIds),
    ]);

    for (const row of (rolesRes.data as
      { user_id: string; role: string }[] | null) ?? []) {
      roles.set(row.user_id, "admin");
    }

    for (const row of (modRes.data as
      | {
          user_id: string;
          status: string;
          suspended_until: string | null;
          reason_code: string | null;
          updated_at: string;
        }[]
      | null) ?? []) {
      let status = row.status as UserModerationStatus;
      if (
        status === "suspended" &&
        row.suspended_until &&
        new Date(row.suspended_until).getTime() <= Date.now()
      ) {
        status = "active";
      }
      moderation.set(row.user_id, {
        status,
        suspended_until: status === "suspended" ? row.suspended_until : null,
        reason_code: row.reason_code,
        updated_at: row.updated_at,
      });
    }

    for (const row of (commentsRes.data as { user_id: string }[] | null) ??
      []) {
      commentCounts.set(row.user_id, (commentCounts.get(row.user_id) ?? 0) + 1);
    }

    // Open reports against user's comments — best-effort via comment authors.
    const { data: authorComments } = await communityFrom(supabase, "comments")
      .select("id, user_id")
      .in("user_id", userIds);

    const commentOwner = new Map<string, string>();
    for (const row of (authorComments as
      { id: string; user_id: string }[] | null) ?? []) {
      commentOwner.set(row.id, row.user_id);
    }

    const commentIdList = [...commentOwner.keys()];
    if (commentIdList.length > 0) {
      const { data: openReports } = await communityFrom(
        supabase,
        "comment_reports",
      )
        .select("comment_id")
        .in("comment_id", commentIdList)
        .in("status", ["open", "reviewing"]);

      for (const report of (openReports as { comment_id: string }[] | null) ??
        []) {
        const owner = commentOwner.get(report.comment_id);
        if (!owner) continue;
        openReportAgainst.set(owner, (openReportAgainst.get(owner) ?? 0) + 1);
      }
    }
  }

  let items: AdminUserListItem[] = profiles.map((profile) => {
    const mod = moderation.get(profile.id);
    return {
      id: profile.id,
      username: profile.username,
      displayName: profile.display_name,
      initial: initialFrom(profile.username, profile.display_name),
      role: roles.get(profile.id) ?? "user",
      status: mod?.status ?? "active",
      suspendedUntil: mod?.suspended_until ?? null,
      reasonCode: mod?.reason_code ?? null,
      joinedAt: profile.created_at,
      commentCount: commentCounts.get(profile.id) ?? 0,
      openReportCountAgainst: openReportAgainst.get(profile.id) ?? 0,
      lastModeratedAt: mod?.updated_at ?? null,
    };
  });

  if (input.status) {
    items = items.filter((item) => item.status === input.status);
  }

  return {
    items,
    total: count ?? items.length,
    page,
    pageSize,
  };
}

export async function getAdminUserDetail(
  userId: string,
): Promise<AdminUserDetail> {
  const list = await listAdminUsers({
    search: null,
    status: null,
    page: 1,
    pageSize: 50,
  });
  const found = list.items.find((item) => item.id === userId);
  if (!found) {
    // Direct fetch when not on first page.
    const supabase = createClient();
    const { data: profile, error } = await communityFrom(supabase, "profiles")
      .select("id, username, display_name, created_at")
      .eq("id", userId)
      .maybeSingle();

    if (error || !profile) throw moderationUnavailable();

    const p = profile as {
      id: string;
      username: string | null;
      display_name: string | null;
      created_at: string;
    };

    const { data: mod } = await communityFrom(
      supabase,
      "user_moderation_status",
    )
      .select(
        "status, suspended_until, reason_code, internal_note, updated_by, updated_at",
      )
      .eq("user_id", userId)
      .maybeSingle();

    const { data: role } = await communityFrom(supabase, "user_roles")
      .select("role")
      .eq("user_id", userId)
      .eq("role", "admin")
      .maybeSingle();

    const modRow = mod as {
      status: string;
      suspended_until: string | null;
      reason_code: string | null;
      internal_note: string | null;
      updated_by: string | null;
      updated_at: string;
    } | null;

    return {
      id: p.id,
      username: p.username,
      displayName: p.display_name,
      initial: initialFrom(p.username, p.display_name),
      role: role ? "admin" : "user",
      status: (modRow?.status as UserModerationStatus) ?? "active",
      suspendedUntil: modRow?.suspended_until ?? null,
      reasonCode: modRow?.reason_code ?? null,
      joinedAt: p.created_at,
      commentCount: 0,
      openReportCountAgainst: 0,
      lastModeratedAt: modRow?.updated_at ?? null,
      internalNote: modRow?.internal_note ?? null,
      updatedBy: modRow?.updated_by ?? null,
    };
  }

  const supabase = createClient();
  const { data: mod } = await communityFrom(supabase, "user_moderation_status")
    .select("internal_note, updated_by")
    .eq("user_id", userId)
    .maybeSingle();

  const modRow = mod as {
    internal_note: string | null;
    updated_by: string | null;
  } | null;

  return {
    ...found,
    internalNote: modRow?.internal_note ?? null,
    updatedBy: modRow?.updated_by ?? null,
  };
}

export async function listModerationAudit(
  input: ListModerationAuditInput,
): Promise<ModerationAuditListResult> {
  const supabase = createClient();
  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 20;
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = communityFrom(supabase, "moderation_actions")
    .select(
      `
      id,
      actor_user_id,
      target_user_id,
      target_comment_id,
      target_report_id,
      action_type,
      reason_code,
      created_at,
      actor:profiles!moderation_actions_actor_user_id_fkey ( username )
    `,
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (input.targetUserId) {
    query = query.eq("target_user_id", input.targetUserId);
  }
  if (input.targetCommentId) {
    query = query.eq("target_comment_id", input.targetCommentId);
  }
  if (input.actionType) {
    query = query.eq("action_type", input.actionType);
  }

  const { data, error, count } = await query;
  if (error) throw moderationUnexpected();

  type Row = {
    id: string;
    actor_user_id: string;
    target_user_id: string | null;
    target_comment_id: string | null;
    target_report_id: string | null;
    action_type: string;
    reason_code: string | null;
    created_at: string;
    actor: { username: string | null } | { username: string | null }[] | null;
  };

  const items: ModerationAuditItem[] = ((data as Row[] | null) ?? []).map(
    (row) => {
      const actor = Array.isArray(row.actor) ? row.actor[0] : row.actor;
      return {
        id: row.id,
        actorUserId: row.actor_user_id,
        actorUsername: actor?.username ?? null,
        targetUserId: row.target_user_id,
        targetCommentId: row.target_comment_id,
        targetReportId: row.target_report_id,
        actionType: row.action_type as ModerationActionType,
        reasonCode: row.reason_code,
        createdAt: row.created_at,
      };
    },
  );

  return {
    items,
    total: count ?? items.length,
    page,
    pageSize,
  };
}

export async function moderateComment(
  input: AdminModerateCommentInput,
): Promise<{
  id: string;
  status: CommentStatus;
  relatedReportsActioned: number;
}> {
  const supabase = createClient();
  const requestId = getRequestId() ?? null;
  const { data, error } = await communityRpc(supabase)(
    "admin_moderate_comment",
    {
      p_comment_id: input.commentId,
      p_action: input.action,
      p_reason_code: input.reasonCode,
      p_internal_note: input.internalNote,
      p_request_id: requestId,
    },
  );

  if (error) mapRpcError(error);

  const row = data as {
    id: string;
    status: string;
    related_reports_actioned?: number;
  };
  safeLog("info", {
    event: "admin_moderate_comment",
    requestId: requestId ?? undefined,
    stage: input.action,
    count: row.related_reports_actioned ?? 0,
  });
  return {
    id: row.id,
    status: row.status as CommentStatus,
    relatedReportsActioned: row.related_reports_actioned ?? 0,
  };
}

export async function resolveCommentReport(
  input: AdminResolveReportInput,
): Promise<{
  id: string;
  status: ReportStatus;
  relatedReportsActioned: number;
}> {
  const supabase = createClient();
  const requestId = getRequestId() ?? null;
  const { data, error } = await communityRpc(supabase)(
    "admin_resolve_comment_report",
    {
      p_report_id: input.reportId,
      p_action: input.action,
      p_resolution_code: input.resolutionCode ?? null,
      p_internal_note: input.internalNote,
      p_comment_action: input.commentAction ?? null,
      p_request_id: requestId,
    },
  );

  if (error) mapRpcError(error);

  const row = data as {
    id: string;
    status: string;
    related_reports_actioned?: number;
  };
  safeLog("info", {
    event: "admin_resolve_report",
    requestId: requestId ?? undefined,
    stage: input.action,
    count: row.related_reports_actioned ?? 0,
  });
  return {
    id: row.id,
    status: row.status as ReportStatus,
    relatedReportsActioned: row.related_reports_actioned ?? 0,
  };
}

export async function setUserModeration(
  input: AdminSetUserModerationInput,
): Promise<{ userId: string; status: UserModerationStatus }> {
  const supabase = createClient();
  const requestId = getRequestId() ?? null;
  const { data, error } = await communityRpc(supabase)(
    "admin_set_user_moderation",
    {
      p_target_user_id: input.targetUserId,
      p_action: input.action,
      p_reason_code: input.reasonCode,
      p_internal_note: input.internalNote,
      p_suspended_until: input.suspendedUntil ?? null,
      p_request_id: requestId,
    },
  );

  if (error) mapRpcError(error);

  const row = data as { user_id: string; status: string };

  // Secondary Auth ban signal — product table remains source of truth.
  if (input.action === "ban" || input.action === "reinstate") {
    try {
      const admin = createAdminClient();
      if (input.action === "ban") {
        await applyPermanentAuthBan(input.targetUserId, admin, requestId);
      } else {
        await clearAuthBan(input.targetUserId, admin, requestId);
      }
    } catch {
      safeLog("warn", {
        event: "auth_ban_sync_failed",
        requestId: requestId ?? undefined,
        stage: input.action,
      });
    }
  }

  safeLog("info", {
    event: "admin_set_user_moderation",
    requestId: requestId ?? undefined,
    stage: input.action,
  });

  return {
    userId: row.user_id,
    status: row.status as UserModerationStatus,
  };
}
