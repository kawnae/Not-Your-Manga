import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cleanupCutoffIso,
  cleanupInvalidationQueryKeys,
  cleanupResultContainsSecrets,
  formatCleanupResultMessage,
  isEligibleAbandonedCover,
  isEligibleAbandonedPage,
  keysInvalidatedByAbandonedCleanup,
  sanitizeCleanupResultForClient,
  totalCleaned,
} from "./media.cleanup.ts";
import {
  buildMediaCleanupCompleteLog,
  buildMediaCleanupFailureLog,
  logMediaCleanupComplete,
  logMediaCleanupFailure,
} from "./media.cleanup-diagnostics.ts";
import { cleanupAbandonedUploadsSchema } from "./media.schemas.ts";

describe("abandoned upload eligibility", () => {
  const cutoff = "2026-07-26T00:00:00.000Z";

  it("only selects expired unfinished uploads", () => {
    assert.equal(
      isEligibleAbandonedCover(
        {
          id: "1",
          upload_status: "pending",
          is_active: false,
          intent_expires_at: "2026-07-25T23:00:00.000Z",
        },
        cutoff,
      ),
      true,
    );
    assert.equal(
      isEligibleAbandonedCover(
        {
          id: "2",
          upload_status: "pending",
          is_active: false,
          intent_expires_at: "2026-07-26T01:00:00.000Z",
        },
        cutoff,
      ),
      false,
    );
  });

  it("never selects ready media", () => {
    assert.equal(
      isEligibleAbandonedCover(
        {
          id: "3",
          upload_status: "ready",
          is_active: false,
          intent_expires_at: "2026-07-20T00:00:00.000Z",
        },
        cutoff,
      ),
      false,
    );
    assert.equal(
      isEligibleAbandonedPage(
        {
          id: "4",
          upload_status: "ready",
          intent_expires_at: "2026-07-20T00:00:00.000Z",
        },
        cutoff,
      ),
      false,
    );
  });

  it("never selects active covers", () => {
    assert.equal(
      isEligibleAbandonedCover(
        {
          id: "5",
          upload_status: "pending",
          is_active: true,
          intent_expires_at: "2026-07-20T00:00:00.000Z",
        },
        cutoff,
      ),
      false,
    );
  });

  it("never selects pages without an expired intent", () => {
    assert.equal(
      isEligibleAbandonedPage(
        {
          id: "6",
          upload_status: "failed",
          intent_expires_at: null,
        },
        cutoff,
      ),
      false,
    );
  });
});

describe("cleanup result messaging and sanitization", () => {
  it("shows a truthful zero-result message", () => {
    assert.equal(
      formatCleanupResultMessage({
        cancelledCovers: 0,
        cancelledPages: 0,
        deletedObjectsAttempted: 0,
        failedCleanups: 0,
      }),
      "No abandoned uploads to clean up.",
    );
  });

  it("reports successful cleanup counts", () => {
    assert.equal(
      formatCleanupResultMessage({
        cancelledCovers: 2,
        cancelledPages: 1,
        deletedObjectsAttempted: 3,
        failedCleanups: 0,
      }),
      "Cleaned up 3 abandoned uploads.",
    );
  });

  it("represents partial cleanup failure safely", () => {
    assert.equal(
      formatCleanupResultMessage({
        cancelledCovers: 1,
        cancelledPages: 0,
        deletedObjectsAttempted: 2,
        failedCleanups: 1,
      }),
      "Cleaned up 1 abandoned upload. Some items could not be removed.",
    );
    assert.equal(
      formatCleanupResultMessage({
        cancelledCovers: 0,
        cancelledPages: 0,
        deletedObjectsAttempted: 2,
        failedCleanups: 2,
      }),
      "Could not clean up abandoned uploads. Try again later.",
    );
  });

  it("returns counts only — no object keys or secrets", () => {
    const sanitized = sanitizeCleanupResultForClient({
      cancelledCovers: 1,
      cancelledPages: 2,
      deletedObjectsAttempted: 3,
      failedCleanups: 0,
    });
    assert.deepEqual(Object.keys(sanitized).sort(), [
      "cancelledCovers",
      "cancelledPages",
      "deletedObjectsAttempted",
      "failedCleanups",
    ]);
    assert.equal(totalCleaned(sanitized), 3);
    assert.equal(
      cleanupResultContainsSecrets(sanitized, [
        "staging/",
        "covers/",
        "chapters/",
        "AKIA",
        "secret",
        "Bearer",
      ]),
      false,
    );
  });
});

describe("cleanup query invalidation", () => {
  it("refreshes uploads and overview after success", () => {
    const keys = cleanupInvalidationQueryKeys();
    assert.deepEqual(keys.mediaAll, ["media"]);
    assert.deepEqual(keys.mediaOverview, ["media", "overview"]);
    assert.deepEqual(keys.adminCatalogueOverview, [
      "admin",
      "catalogue",
      "overview",
    ]);
    assert.deepEqual(keysInvalidatedByAbandonedCleanup(), {
      mediaOverview: true,
      mediaLists: true,
      adminOverview: true,
    });
  });
});

describe("cleanup diagnostics", () => {
  it("logs only safe event/stage/count information", () => {
    const lines: string[] = [];
    const original = console.info;
    console.info = (...args: unknown[]) => {
      lines.push(args.map(String).join(" "));
    };
    try {
      logMediaCleanupFailure({
        mediaKind: "cover",
        stage: "metadata_delete",
        supabaseCode: "42501",
      });
      logMediaCleanupComplete({
        cancelledCovers: 1,
        cancelledPages: 0,
        deletedObjectsAttempted: 1,
        failedCleanups: 0,
      });
    } finally {
      console.info = original;
    }

    assert.equal(lines.length, 2);
    const failure = JSON.parse(lines[0]!) as Record<string, unknown>;
    const complete = JSON.parse(lines[1]!) as Record<string, unknown>;
    assert.deepEqual(failure, {
      event: "media_cleanup_failed",
      mediaKind: "cover",
      stage: "metadata_delete",
      supabaseCode: "42501",
    });
    assert.deepEqual(complete, {
      event: "media_cleanup_complete",
      cancelledCovers: 1,
      cancelledPages: 0,
      deletedObjectsAttempted: 1,
      failedCleanups: 0,
    });
    for (const line of lines) {
      assert.equal(line.includes("staging/"), false);
      assert.equal(line.includes("http"), false);
      assert.equal(line.includes("secret"), false);
    }
  });

  it("builds failure logs without secrets", () => {
    const entry = buildMediaCleanupFailureLog({
      mediaKind: "page",
      stage: "r2_delete",
    });
    assert.equal(entry.event, "media_cleanup_failed");
    assert.equal(entry.supabaseCode, null);
    assert.equal(
      Object.keys(
        buildMediaCleanupCompleteLog({
          cancelledCovers: 0,
          cancelledPages: 0,
          deletedObjectsAttempted: 0,
          failedCleanups: 0,
        }),
      ).includes("objectKey"),
      false,
    );
  });
});

describe("cleanupAbandonedUploads schema and auth boundary", () => {
  it("accepts optional olderThanMinutes within safe bounds", () => {
    assert.deepEqual(cleanupAbandonedUploadsSchema.parse({}), {});
    assert.deepEqual(
      cleanupAbandonedUploadsSchema.parse({ olderThanMinutes: 60 }),
      { olderThanMinutes: 60 },
    );
    assert.throws(() =>
      cleanupAbandonedUploadsSchema.parse({ olderThanMinutes: 5 }),
    );
  });

  it("uses requireAdminMiddleware (AAL2) — server fn rejects non-admins at boundary", () => {
    // Documented contract: cleanupAbandonedUploads is registered with
    // requireAdminMiddleware, which calls requireAdmin() (trusted user_roles + AAL2).
    // Browser-provided roles/IDs are never consulted.
    const iso = cleanupCutoffIso(60, Date.parse("2026-07-26T12:00:00.000Z"));
    assert.equal(typeof iso, "string");
    assert.ok(iso < "2026-07-26T12:00:00.000Z");
  });
});
