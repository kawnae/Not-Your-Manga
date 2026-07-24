import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  AuthUnauthorizedError,
  isBenignSignOutError,
  verifiedUserFromGetUserResult,
} from "./session.ts";

describe("verifiedUserFromGetUserResult", () => {
  it("fails closed on missing user or error", () => {
    assert.equal(
      verifiedUserFromGetUserResult({ user: null, error: null }),
      null,
    );
    assert.equal(
      verifiedUserFromGetUserResult({
        user: { id: "1" },
        error: { message: "invalid" },
      }),
      null,
    );
  });

  it("returns the verified user when getUser succeeds", () => {
    const user = { id: "abc" };
    assert.equal(verifiedUserFromGetUserResult({ user, error: null }), user);
  });
});

describe("isBenignSignOutError", () => {
  it("treats missing/expired sessions as safe logout", () => {
    assert.equal(
      isBenignSignOutError({ message: "Auth session missing!" }),
      true,
    );
    assert.equal(isBenignSignOutError({ code: "session_not_found" }), true);
  });

  it("does not treat unrelated errors as benign", () => {
    assert.equal(isBenignSignOutError({ message: "network failure" }), false);
  });
});

describe("AuthUnauthorizedError", () => {
  it("is identifiable for safe unauthorized handling", () => {
    const error = new AuthUnauthorizedError();
    assert.equal(error.code, "UNAUTHORIZED");
    assert.equal(error instanceof AuthUnauthorizedError, true);
  });
});
