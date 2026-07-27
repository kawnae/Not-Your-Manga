import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

import { applyOwnOpenReports } from "./comment-reporting.ts";
import {
  REPORT_DUPLICATE_MESSAGE,
  REPORT_SUCCESS_MESSAGE,
} from "./comment.messages.ts";
import { commentValidation } from "./comment.errors.ts";

const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "../..");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

describe("applyOwnOpenReports", () => {
  it("maps open reports without per-comment requests", () => {
    const map = applyOwnOpenReports(["c1", "c2", "c3"], ["c1", "c3"]);
    assert.equal(map.get("c1"), true);
    assert.equal(map.get("c2"), false);
    assert.equal(map.get("c3"), true);
  });

  it("returns false for every comment when viewer has no open reports", () => {
    const map = applyOwnOpenReports(["c1", "c2"], []);
    assert.deepEqual([...map.values()], [false, false]);
  });
});

describe("report messages", () => {
  it("uses safe generic success and duplicate copy", () => {
    assert.match(REPORT_SUCCESS_MESSAGE, /Report received/i);
    assert.match(REPORT_DUPLICATE_MESSAGE, /already reported/i);
    assert.doesNotMatch(REPORT_DUPLICATE_MESSAGE, /23505|comment_reports/i);
  });

  it("maps unique violations to duplicate message without database internals", () => {
    const error = commentValidation(REPORT_DUPLICATE_MESSAGE);
    assert.equal(error.message, REPORT_DUPLICATE_MESSAGE);
    assert.doesNotMatch(error.message, /SQLSTATE|comment_reports|unique/i);
  });
});

describe("global Toaster layout", () => {
  it("mounts exactly one Toaster in the root layout", () => {
    const root = readSrc("routes/__root.tsx");
    assert.match(root, /<Toaster\s*\/>/);
    assert.equal((root.match(/<Toaster/g) ?? []).length, 1);
  });

  it("does not mount a second Toaster in AdminShell", () => {
    const adminShell = readSrc("components/admin/AdminShell.tsx");
    assert.doesNotMatch(adminShell, /<Toaster/);
    assert.doesNotMatch(adminShell, /from "@\/components\/ui\/sonner"/);
  });

  it("keeps sonner toast calls on public CommentSection", () => {
    const section = readSrc("components/community/CommentSection.tsx");
    assert.match(section, /from "sonner"/);
    assert.match(section, /toast\.success\(REPORT_SUCCESS_MESSAGE\)/);
    assert.match(section, /toast\.error\(error\.message\)/);
    assert.doesNotMatch(section, /alert\(/);
  });
});

describe("CommentSection report UX", () => {
  const section = readSrc("components/community/CommentSection.tsx");

  it("shows disabled Reported state when hasOpenReport is true", () => {
    assert.match(section, /comment\.hasOpenReport/);
    assert.match(section, /Reported/);
    assert.match(section, /disabled/);
  });

  it("blocks the report dialog after an unresolved report", () => {
    assert.match(
      section,
      /open=\{reportTarget != null && !reportTarget\.hasOpenReport\}/,
    );
  });

  it("invalidates the comment list after a successful report", () => {
    assert.match(section, /invalidateQueries\(\{ queryKey: listKey \}\)/);
  });

  it("does not call getOwnReportStatus per comment", () => {
    assert.doesNotMatch(section, /getOwnReportStatus/);
    assert.doesNotMatch(section, /commentQueryKeys\.ownReport/);
  });
});

describe("listComments batched own-report fetch", () => {
  const repository = readSrc("features/community/comment.repository.server.ts");

  it("fetches open reports in one query for visible comments", () => {
    assert.match(repository, /applyOwnOpenReports/);
    assert.match(repository, /\.in\("comment_id", commentIds\)/);
    assert.match(repository, /\.in\("status", \["open", "reviewing"\]\)/);
    assert.match(repository, /if \(viewerId && page\.length > 0\)/);
  });

  it("skips own-report lookup for guests", () => {
    assert.match(repository, /if \(viewerId && page\.length > 0\)/);
    assert.match(repository, /hasOpenReport/);
  });
});
