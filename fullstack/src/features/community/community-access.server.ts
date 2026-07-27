/**
 * Community access helpers.
 *
 * - requireCommunityAccess: must not be banned or actively suspended
 *   (comments, reports, ratings, bookmarks, reading progress writes).
 * - requireActiveUser: must not be banned. Suspended users remain "active"
 *   for privacy rights (export/deletion) and profile correction.
 *
 * Banned and suspended users may still exercise privacy export/deletion
 * (Task 14 / Task 15 intent) — do not gate privacy.functions on these helpers.
 */

import { forbiddenError, unauthenticatedError } from "@/lib/auth/errors";
import { createClient } from "@/lib/supabase/server.server";

import {
  commentBanned,
  commentSuspended,
  commentUnexpected,
} from "./comment.errors.ts";
import type { CommunityAccessSummary } from "./comment.types.ts";

type CommunityAccessRpcRow = {
  status: string;
  restricted: boolean;
  suspended_until: string | null;
};

function mapAccessRow(
  row: CommunityAccessRpcRow | null | undefined,
): CommunityAccessSummary {
  if (!row) {
    return {
      status: "active",
      suspendedUntil: null,
      isCommunityActive: true,
      isBanned: false,
    };
  }

  const status =
    row.status === "banned" || row.status === "suspended"
      ? row.status
      : "active";
  const restricted = Boolean(row.restricted);
  const isBanned = status === "banned";

  return {
    status,
    suspendedUntil: row.suspended_until,
    isCommunityActive: !restricted,
    isBanned,
  };
}

/**
 * Safe self-facing summary via get_own_community_access (no internal notes).
 * Public RPC is SECURITY INVOKER wrapping a private DEFINER helper.
 */
export async function getOwnCommunityAccessSummary(): Promise<CommunityAccessSummary> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("get_own_community_access");

  if (error) {
    throw commentUnexpected();
  }

  const row = Array.isArray(data) ? data[0] : data;
  return mapAccessRow(row as CommunityAccessRpcRow | null | undefined);
}

/**
 * Require community write access (comments, reports, library writes).
 * Suspended and banned users fail closed with distinct errors.
 */
export async function requireCommunityAccess(): Promise<CommunityAccessSummary> {
  let summary: CommunityAccessSummary;
  try {
    summary = await getOwnCommunityAccessSummary();
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "message" in error &&
      String((error as { message: unknown }).message)
        .toUpperCase()
        .includes("UNAUTHENTICATED")
    ) {
      throw unauthenticatedError();
    }
    throw error;
  }

  if (summary.isBanned || summary.status === "banned") {
    throw commentBanned();
  }
  if (!summary.isCommunityActive || summary.status === "suspended") {
    throw commentSuspended(
      summary.suspendedUntil
        ? `Your community access is suspended until ${new Date(summary.suspendedUntil).toLocaleString()}.`
        : undefined,
    );
  }
  return summary;
}

/**
 * Require the account is not banned.
 * Suspended users are allowed (privacy / profile correction).
 */
export async function requireActiveUser(): Promise<CommunityAccessSummary> {
  const summary = await getOwnCommunityAccessSummary();
  if (summary.isBanned || summary.status === "banned") {
    throw forbiddenError("Your account cannot perform this action.");
  }
  return summary;
}
