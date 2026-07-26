import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { safeInternalPath } from "./redirect.ts";

describe("safeInternalPath", () => {
  it("allows same-origin relative paths", () => {
    assert.equal(safeInternalPath("/library", "/"), "/library");
    assert.equal(
      safeInternalPath("/library?tab=edit-profile", "/"),
      "/library?tab=edit-profile",
    );
    assert.equal(safeInternalPath("/manga/foo#ch", "/"), "/manga/foo#ch");
  });

  it("rejects external, protocol-relative, and malformed redirects", () => {
    assert.equal(safeInternalPath("https://evil.com", "/library"), "/library");
    assert.equal(safeInternalPath("//evil.com", "/library"), "/library");
    assert.equal(safeInternalPath("\\\\evil.com", "/library"), "/library");
    assert.equal(safeInternalPath("library", "/library"), "/library");
    assert.equal(safeInternalPath("", "/library"), "/library");
    assert.equal(safeInternalPath(null, "/library"), "/library");
    assert.equal(safeInternalPath("/path\n/next", "/library"), "/library");
    assert.equal(safeInternalPath("/path\r/next", "/library"), "/library");
  });

  it("rejects encoded protocol-relative paths", () => {
    assert.equal(safeInternalPath("/%2f%2fevil.com", "/library"), "/library");
    assert.equal(safeInternalPath("/%2F%2Fevil.com", "/library"), "/library");
    assert.equal(
      safeInternalPath("/%252f%252fevil.com", "/library"),
      "/library",
    );
  });

  it("rejects javascript and data URLs", () => {
    assert.equal(safeInternalPath("javascript:alert(1)", "/"), "/");
    assert.equal(safeInternalPath("data:text/html,hi", "/"), "/");
  });
});
