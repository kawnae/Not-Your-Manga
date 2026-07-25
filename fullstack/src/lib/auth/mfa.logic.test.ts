import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  canAdminRemoveVerifiedFactor,
  resolveTotpFriendlyName,
} from "./mfa.logic.ts";
import { publicAuthError } from "./types.ts";

describe("resolveTotpFriendlyName", () => {
  it("uses a unique default when no name is requested", () => {
    assert.equal(
      resolveTotpFriendlyName({ existingNames: [] }),
      "Authenticator 1",
    );
    assert.equal(
      resolveTotpFriendlyName({
        existingNames: ["Authenticator 1", "Authenticator app"],
      }),
      "Authenticator 2",
    );
  });

  it("accepts a unique requested device name", () => {
    assert.equal(
      resolveTotpFriendlyName({
        requested: "  iPhone Authenticator  ",
        existingNames: ["Authenticator 1"],
      }),
      "iPhone Authenticator",
    );
  });

  it("avoids colliding with existing friendly names", () => {
    assert.equal(
      resolveTotpFriendlyName({
        requested: "Backup Authenticator",
        existingNames: ["Backup Authenticator"],
      }),
      "Backup Authenticator 2",
    );
    assert.equal(
      resolveTotpFriendlyName({
        requested: "Authenticator app",
        existingNames: ["Authenticator app"],
      }),
      "Authenticator app 2",
    );
  });

  it("never reuses a fixed identical friendlyName for a second factor", () => {
    const first = resolveTotpFriendlyName({
      requested: "Authenticator app",
      existingNames: [],
    });
    const second = resolveTotpFriendlyName({
      requested: "Authenticator app",
      existingNames: [first],
    });
    assert.notEqual(first, second);
  });
});

describe("canAdminRemoveVerifiedFactor", () => {
  it("blocks admin removal of the final verified factor", () => {
    assert.deepEqual(
      canAdminRemoveVerifiedFactor({
        isAdmin: true,
        factorId: "f1",
        verifiedFactors: [{ id: "f1" }],
      }),
      { allowed: false, reason: "final_factor" },
    );
  });

  it("allows admin removal when two or more verified factors exist", () => {
    assert.deepEqual(
      canAdminRemoveVerifiedFactor({
        isAdmin: true,
        factorId: "f1",
        verifiedFactors: [{ id: "f1" }, { id: "f2" }],
      }),
      { allowed: true },
    );
  });

  it("allows normal users to remove their final factor", () => {
    assert.deepEqual(
      canAdminRemoveVerifiedFactor({
        isAdmin: false,
        factorId: "f1",
        verifiedFactors: [{ id: "f1" }],
      }),
      { allowed: true },
    );
  });

  it("rejects unknown factor ids from a stale client list", () => {
    assert.deepEqual(
      canAdminRemoveVerifiedFactor({
        isAdmin: true,
        factorId: "missing",
        verifiedFactors: [{ id: "f1" }, { id: "f2" }],
      }),
      { allowed: false, reason: "not_found" },
    );
  });
});

describe("MFA error mapping", () => {
  it("maps duplicate friendly-name conflicts safely", () => {
    assert.match(
      publicAuthError({
        code: "mfa_factor_name_conflict",
        message: "factor name already exists",
      }),
      /name is already in use/i,
    );
  });

  it("does not tell users to remove a factor when enrollment naming fails", () => {
    const message = publicAuthError({
      message: "A factor with this name already exists",
    });
    assert.doesNotMatch(message, /Remove or replace it first/i);
  });
});
