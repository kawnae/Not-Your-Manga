import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  commentBodySchema,
  commentCreateInputSchema,
  commentReportCreateInputSchema,
  reportReasonSchema,
} from "../community/comment.schemas.ts";

describe("commentBodySchema", () => {
  it("enforces trimmed length and normalizes newlines", () => {
    assert.equal(commentBodySchema.parse("  hello  "), "hello");
    assert.equal(commentBodySchema.parse("a\r\nb"), "a\nb");
    assert.equal(commentBodySchema.parse("a\n\n\n\nb"), "a\n\nb");
    assert.throws(() => commentBodySchema.parse(""));
    assert.throws(() => commentBodySchema.parse("x".repeat(2001)));
  });

  it("rejects control characters but allows tab and newline", () => {
    assert.equal(commentBodySchema.parse("ok\tline\nnext"), "ok\tline\nnext");
    assert.throws(() => commentBodySchema.parse("bad\u0000byte"));
    assert.throws(() => commentBodySchema.parse("bad\u0007bell"));
  });

  it("limits http(s) links", () => {
    const links = Array.from(
      { length: 6 },
      (_, i) => `https://example.com/${i}`,
    ).join(" ");
    assert.throws(() => commentBodySchema.parse(links));
    assert.equal(
      commentBodySchema.parse("see https://a.com and https://b.com"),
      "see https://a.com and https://b.com",
    );
  });

  it("stores XSS-like payloads as inert plain text strings", () => {
    const payload = '<script>alert("xss")</script>';
    const parsed = commentBodySchema.parse(payload);
    assert.equal(parsed, payload);
    assert.equal(typeof parsed, "string");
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
  it("validates new reasons and rejects reviewer fields", () => {
    assert.equal(reportReasonSchema.parse("spam"), "spam");
    assert.equal(reportReasonSchema.parse("hate_or_abuse"), "hate_or_abuse");
    assert.equal(
      reportReasonSchema.parse("violence_or_threat"),
      "violence_or_threat",
    );
    assert.throws(() => reportReasonSchema.parse("hate_speech"));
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
