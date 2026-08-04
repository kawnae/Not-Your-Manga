import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  EMAIL_FORMAT_ERROR,
  getConfirmPasswordError,
  getEmailFormatError,
  getPasswordError,
  getSignInIdentifierError,
  getUsernameFormatError,
  PASSWORD_COMPLEXITY_ERROR,
  PASSWORD_LENGTH_ERROR,
  PASSWORD_MISMATCH_ERROR,
  USERNAME_CHARSET_ERROR,
  USERNAME_LENGTH_ERROR,
} from "./field-rules.ts";

describe("getEmailFormatError", () => {
  it("stays quiet while empty", () => {
    assert.equal(getEmailFormatError(""), null);
    assert.equal(getEmailFormatError("  "), null);
  });

  it("rejects incomplete hosts and accepts dotted domains", () => {
    assert.equal(getEmailFormatError("dat@outlook"), EMAIL_FORMAT_ERROR);
    assert.equal(getEmailFormatError("dat@yahoo"), EMAIL_FORMAT_ERROR);
    assert.equal(getEmailFormatError("dat@example.com"), null);
    assert.equal(getEmailFormatError("dat@outlook.com"), null);
  });
});

describe("getSignInIdentifierError", () => {
  it("ignores usernames and validates email-shaped values", () => {
    assert.equal(getSignInIdentifierError("reader_01"), null);
    assert.equal(getSignInIdentifierError("dat@outlook"), EMAIL_FORMAT_ERROR);
    assert.equal(getSignInIdentifierError("dat@outlook.com"), null);
  });
});

describe("getPasswordError", () => {
  it("prefers length over complexity", () => {
    assert.equal(getPasswordError("Ab!"), PASSWORD_LENGTH_ERROR);
    assert.equal(getPasswordError("a".repeat(17)), PASSWORD_LENGTH_ERROR);
    assert.equal(getPasswordError("abcdefgh"), PASSWORD_COMPLEXITY_ERROR);
    assert.equal(getPasswordError("abcdefg1"), PASSWORD_COMPLEXITY_ERROR);
    assert.equal(getPasswordError("abcdefg!"), PASSWORD_COMPLEXITY_ERROR);
    assert.equal(getPasswordError("abcdefg1!"), null);
  });
});

describe("getConfirmPasswordError", () => {
  it("reports mismatch only once confirm has content", () => {
    assert.equal(getConfirmPasswordError("abcdefg1!", ""), null);
    assert.equal(
      getConfirmPasswordError("abcdefg1!", "abcdefg1?"),
      PASSWORD_MISMATCH_ERROR,
    );
    assert.equal(getConfirmPasswordError("abcdefg1!", "abcdefg1!"), null);
  });
});

describe("getUsernameFormatError", () => {
  it("checks length before charset", () => {
    assert.equal(getUsernameFormatError("ab"), USERNAME_LENGTH_ERROR);
    assert.equal(getUsernameFormatError("a!"), USERNAME_LENGTH_ERROR);
    assert.equal(getUsernameFormatError("reader-01"), USERNAME_CHARSET_ERROR);
    assert.equal(getUsernameFormatError("Reader_01"), null);
  });
});
