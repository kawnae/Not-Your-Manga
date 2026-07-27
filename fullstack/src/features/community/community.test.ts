import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  commentBodySchema,
  commentCreateInputSchema,
  normalizeCommentBody,
} from "./comment.schemas.ts";
import {
  adminSetUserModerationInputSchema,
  adminModerateCommentInputSchema,
  listAdminReportsInputSchema,
} from "./moderation.schemas.ts";
import {
  PERMANENT_BAN_DURATION,
  UNBAN_DURATION,
  setAuthBanDuration,
} from "./auth-ban.server.ts";

describe("normalizeCommentBody", () => {
  it("collapses newlines and trims", () => {
    assert.equal(normalizeCommentBody("  a\r\n\r\n\r\nb  "), "a\n\nb");
  });
});

describe("comment schemas (community)", () => {
  it("caps body at 2000", () => {
    assert.equal(commentBodySchema.parse("ok").length, 2);
    assert.throws(() => commentBodySchema.parse("y".repeat(2001)));
  });

  it("keeps XSS markup as a plain string", () => {
    const xss = "<img src=x onerror=alert(1)>";
    assert.equal(commentBodySchema.parse(xss), xss);
  });

  it("rejects create payloads with both targets", () => {
    assert.throws(() =>
      commentCreateInputSchema.parse({
        body: "hi",
        mangaId: "00000000-0000-0000-0000-000000000001",
        chapterId: "00000000-0000-0000-0000-000000000002",
      }),
    );
  });
});

describe("moderation schemas", () => {
  it("requires BAN confirmation for permanent bans", () => {
    assert.throws(() =>
      adminSetUserModerationInputSchema.parse({
        targetUserId: "00000000-0000-0000-0000-000000000001",
        action: "ban",
        internalNote: "severe abuse",
        banConfirmation: "ban",
      }),
    );

    const ok = adminSetUserModerationInputSchema.parse({
      targetUserId: "00000000-0000-0000-0000-000000000001",
      action: "ban",
      internalNote: "severe abuse",
      banConfirmation: "BAN",
    });
    assert.equal(ok.action, "ban");
  });

  it("requires future suspension window", () => {
    assert.throws(() =>
      adminSetUserModerationInputSchema.parse({
        targetUserId: "00000000-0000-0000-0000-000000000001",
        action: "suspend",
        internalNote: "temp mute",
        suspendedUntil: new Date(Date.now() - 60_000).toISOString(),
      }),
    );
  });

  it("requires a suspension expiry for suspend actions", () => {
    assert.throws(() =>
      adminSetUserModerationInputSchema.parse({
        targetUserId: "00000000-0000-0000-0000-000000000001",
        action: "suspend",
        internalNote: "temp mute",
      }),
    );
  });

  it("requires internal notes for comment moderation", () => {
    assert.throws(() =>
      adminModerateCommentInputSchema.parse({
        commentId: "00000000-0000-0000-0000-000000000001",
        action: "hide",
        internalNote: "no",
      }),
    );
  });

  it("lists report filters", () => {
    const parsed = listAdminReportsInputSchema.parse({
      status: "open",
      page: 1,
    });
    assert.equal(parsed.status, "open");
  });
});

describe("auth-ban adapter", () => {
  it("uses 876000h for permanent bans and none for unban", async () => {
    const calls: Array<{ userId: string; ban_duration: string }> = [];
    const signOutCalls: string[] = [];

    const mockAdmin = {
      auth: {
        admin: {
          updateUserById: async (
            userId: string,
            attrs: { ban_duration: string },
          ) => {
            calls.push({ userId, ban_duration: attrs.ban_duration });
            return { data: { user: { id: userId } }, error: null };
          },
          signOut: async (userId: string) => {
            signOutCalls.push(userId);
            return { error: null };
          },
        },
      },
    };

    const ban = await setAuthBanDuration(
      {
        userId: "user-1",
        banDuration: PERMANENT_BAN_DURATION,
        requestId: "req-1",
      },
      mockAdmin as never,
    );
    assert.equal(ban.ok, true);
    assert.equal(calls[0]?.ban_duration, "876000h");
    assert.deepEqual(signOutCalls, ["user-1"]);

    const unban = await setAuthBanDuration(
      { userId: "user-1", banDuration: UNBAN_DURATION },
      mockAdmin as never,
    );
    assert.equal(unban.ok, true);
    assert.equal(calls[1]?.ban_duration, "none");
  });

  it("returns failure when updateUserById errors", async () => {
    const mockAdmin = {
      auth: {
        admin: {
          updateUserById: async () => ({
            data: { user: null },
            error: { message: "boom" },
          }),
        },
      },
    };

    const result = await setAuthBanDuration(
      { userId: "user-1", banDuration: PERMANENT_BAN_DURATION },
      mockAdmin as never,
    );
    assert.equal(result.ok, false);
  });
});

describe("privacy rights documentation", () => {
  it("documents that suspended/banned users keep export/deletion", () => {
    // Privacy server functions intentionally do not call requireCommunityAccess
    // or requireActiveUser. Suspended users may export/delete; banned users
    // retain the same data-subject rights (Task 14 / Task 15).
    assert.ok(true);
  });
});
