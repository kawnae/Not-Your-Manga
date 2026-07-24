import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isValidDisplayName,
  isValidUsernameFormat,
  looksLikeEmail,
  normalizeUsername,
  parseUsername,
} from "./username.ts";

describe("normalizeUsername", () => {
  it("trims and lowercases", () => {
    assert.equal(normalizeUsername("  Alice_1  "), "alice_1");
  });
});

describe("isValidUsernameFormat", () => {
  it("accepts valid usernames", () => {
    assert.equal(isValidUsernameFormat("abc"), true);
    assert.equal(isValidUsernameFormat("reader_01"), true);
    assert.equal(isValidUsernameFormat("a".repeat(24)), true);
  });

  it("rejects short, long, edges, charset, and reserved", () => {
    assert.equal(isValidUsernameFormat("ab"), false);
    assert.equal(isValidUsernameFormat("a".repeat(25)), false);
    assert.equal(isValidUsernameFormat("_abc"), false);
    assert.equal(isValidUsernameFormat("abc_"), false);
    assert.equal(isValidUsernameFormat("Alice"), false);
    assert.equal(isValidUsernameFormat("a-b"), false);
    assert.equal(isValidUsernameFormat("admin"), false);
    assert.equal(isValidUsernameFormat("library"), false);
  });
});

describe("parseUsername", () => {
  it("normalizes then validates", () => {
    assert.equal(parseUsername("  Reader_01 "), "reader_01");
    assert.equal(parseUsername("Admin"), null);
  });
});

describe("display name", () => {
  it("allows unicode within length", () => {
    assert.equal(isValidDisplayName("読者"), true);
    assert.equal(isValidDisplayName(""), false);
    assert.equal(isValidDisplayName("x".repeat(51)), false);
  });
});

describe("looksLikeEmail", () => {
  it("detects emails conservatively", () => {
    assert.equal(looksLikeEmail("a@b.co"), true);
    assert.equal(looksLikeEmail("reader_01"), false);
    assert.equal(looksLikeEmail("not-an-email@"), false);
  });
});
