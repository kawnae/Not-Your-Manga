import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  commentBodySchema,
  commentCreateInputSchema,
  commentReportCreateInputSchema,
  reportReasonSchema,
} from "./schema.ts";

describe("commentBodySchema", () => {
  it("enforces trimmed length", () => {
    assert.equal(commentBodySchema.parse("  hello  "), "hello");
    assert.throws(() => commentBodySchema.parse(""));
    assert.throws(() => commentBodySchema.parse("x".repeat(4001)));
  });
});

describe("commentCreateInputSchema", () => {
  it("requires exactly one target and rejects privileged fields", () => {
    const ok = commentCreateInputSchema.parse({
      body: "Great chapter",
      mangaId: "00000000-0000-0000-0000-000000000001",
    });
    assert.equal(ok.body, "Great chapter");

    assert.throws(() =>
      commentCreateInputSchema.parse({
        body: "x",
        mangaId: "00000000-0000-0000-0000-000000000001",
        chapterId: "00000000-0000-0000-0000-000000000002",
      }),
    );

    assert.throws(() =>
      commentCreateInputSchema.parse({
        body: "x",
        mangaId: "00000000-0000-0000-0000-000000000001",
        status: "visible",
        userId: "00000000-0000-0000-0000-000000000099",
      }),
    );
  });
});

describe("comment reports", () => {
  it("validates reasons and rejects reviewer fields", () => {
    assert.equal(reportReasonSchema.parse("spam"), "spam");
    assert.throws(() =>
      commentReportCreateInputSchema.parse({
        commentId: "00000000-0000-0000-0000-000000000001",
        reason: "spam",
        status: "actioned",
        reviewedBy: "00000000-0000-0000-0000-000000000002",
      }),
    );
  });
});
