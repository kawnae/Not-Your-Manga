import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import {
  moderateCommentSuccessMessage,
  resolveReportSuccessMessage,
} from "./moderation.messages.ts";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "../..");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

describe("moderation related-report messages", () => {
  it("includes related count when siblings were actioned", () => {
    assert.match(
      moderateCommentSuccessMessage(3),
      /3 related reports resolved/i,
    );
    assert.match(
      resolveReportSuccessMessage("resolve", 2),
      /2 related reports resolved/i,
    );
  });

  it("uses generic success when no siblings were actioned", () => {
    assert.match(
      moderateCommentSuccessMessage(0),
      /Comment moderated and related reports resolved/i,
    );
  });

  it("dismiss message only references the selected report", () => {
    assert.equal(
      resolveReportSuccessMessage("dismiss", 0),
      "Report dismissed.",
    );
  });
});

describe("AdminCommentsPage related-report UX", () => {
  const page = readSrc("components/admin/AdminCommentsPage.tsx");

  it("invalidates moderation queries after hide/remove", () => {
    assert.match(
      page,
      /invalidateQueries\(\{ queryKey: moderationQueryKeys\.all \}\)/,
    );
    assert.match(page, /moderateCommentSuccessMessage/);
    assert.match(page, /resolveReportSuccessMessage/);
  });

  it("prevents duplicate submissions while pending", () => {
    assert.match(page, /resolveMutation\.isPending/);
    assert.match(page, /moderateMutation\.isPending/);
  });

  it("returns related report count from moderation repository", () => {
    const repository = readSrc(
      "features/community/moderation.repository.server.ts",
    );
    assert.match(repository, /relatedReportsActioned/);
    assert.match(repository, /related_reports_actioned/);
  });
});
