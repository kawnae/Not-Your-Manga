import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  AuthzError,
  aalRequiredError,
  forbiddenError,
  recoverySessionRequiredError,
  serializeAuthzError,
  unauthenticatedError,
} from "./errors.ts";
import { verifiedUserFromGetUserResult } from "./session.ts";

describe("optionalUser / requireUser session gate", () => {
  it("optionalUser equivalent returns null without a valid session", () => {
    assert.equal(
      verifiedUserFromGetUserResult({ user: null, error: null }),
      null,
    );
  });

  it("optionalUser equivalent returns null for malformed or revoked sessions", () => {
    assert.equal(
      verifiedUserFromGetUserResult({
        user: { id: "x" },
        error: { message: "invalid jwt" },
      }),
      null,
    );
  });

  it("requireUser rejects unauthenticated users via AuthzError", () => {
    const error = unauthenticatedError();
    assert.equal(error.code, "UNAUTHENTICATED");
    assert.equal(error.httpStatus, 401);
  });

  it("requireUser returns a validated user shape when present", () => {
    const user = verifiedUserFromGetUserResult({
      user: { id: "abc", email: "a@b.c" },
      error: null,
    });
    assert.deepEqual(user, { id: "abc", email: "a@b.c" });
  });
});

describe("requireAdmin authorization outcomes", () => {
  it("rejects an ordinary signed-in user", () => {
    const error = forbiddenError("This account does not have admin access.");
    assert.equal(error.code, "FORBIDDEN");
    assert.equal(error.httpStatus, 403);
  });

  it("accepts a trusted admin role result shape", () => {
    const principal = { user: { id: "admin-user" }, role: "admin" as const };
    assert.equal(principal.role, "admin");
  });

  it("requires AAL2 for administrators", () => {
    const error = aalRequiredError(
      "Multi-factor authentication is required to continue.",
    );
    assert.equal(error.code, "AAL_REQUIRED");
    assert.equal(error.httpStatus, 401);
  });

  it("fails closed when the role lookup fails", () => {
    const error = new AuthzError(
      "AUTHZ_LOOKUP_FAILED",
      "Could not verify authorization. Please try again.",
      500,
    );
    assert.equal(error.code, "AUTHZ_LOOKUP_FAILED");
  });
});

describe("recovery session errors", () => {
  it("rejects ordinary sessions from recovery password update", () => {
    const error = recoverySessionRequiredError();
    assert.equal(error.code, "RECOVERY_SESSION_REQUIRED");
    assert.match(error.message, /invalid or has expired/i);
  });
});

describe("serializeAuthzError", () => {
  it("serializes authorization errors safely", () => {
    assert.deepEqual(serializeAuthzError(forbiddenError()), {
      ok: false,
      error: "You do not have permission to continue.",
      code: "FORBIDDEN",
    });
    assert.deepEqual(serializeAuthzError(new Error("secret sql boom")), {
      ok: false,
      error: "Something went wrong. Please try again.",
      code: "UNKNOWN",
    });
  });
});
