import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ADMIN_ACCOUNT_DELETION_BLOCKED_ERROR,
  canSelfDeleteAccount,
  requiredAalForAccountDeletion,
} from "./account-deletion.logic.ts";
import { deleteAuthUser } from "./account-deletion.server.ts";
import {
  ACCOUNT_DELETE_CONFIRM_PHRASE,
  deleteOwnAccountSchema,
} from "./schemas.ts";

describe("deleteOwnAccountSchema", () => {
  it("accepts the exact DELETE confirm phrase", () => {
    const parsed = deleteOwnAccountSchema.parse({
      confirmPhrase: ACCOUNT_DELETE_CONFIRM_PHRASE,
    });
    assert.equal(parsed.confirmPhrase, "DELETE");
  });

  it("rejects wrong or mistyped phrases", () => {
    assert.throws(() =>
      deleteOwnAccountSchema.parse({ confirmPhrase: "delete" }),
    );
    assert.throws(() =>
      deleteOwnAccountSchema.parse({ confirmPhrase: "DELETE " }),
    );
    assert.throws(() => deleteOwnAccountSchema.parse({ confirmPhrase: "BAN" }));
    assert.throws(() => deleteOwnAccountSchema.parse({}));
  });
});

describe("canSelfDeleteAccount", () => {
  it("allows ordinary users", () => {
    assert.deepEqual(canSelfDeleteAccount({ isAdmin: false }), {
      allowed: true,
    });
  });

  it("blocks administrators", () => {
    assert.deepEqual(canSelfDeleteAccount({ isAdmin: true }), {
      allowed: false,
      reason: "admin",
    });
    assert.equal(
      ADMIN_ACCOUNT_DELETION_BLOCKED_ERROR.includes("Administrator"),
      true,
    );
  });
});

describe("requiredAalForAccountDeletion", () => {
  it("requires aal2 when MFA is enrolled", () => {
    assert.equal(
      requiredAalForAccountDeletion({ hasVerifiedMfa: true }),
      "aal2",
    );
  });

  it("requires aal1 when MFA is not enrolled", () => {
    assert.equal(
      requiredAalForAccountDeletion({ hasVerifiedMfa: false }),
      "aal1",
    );
  });
});

describe("deleteAuthUser", () => {
  it("calls admin.deleteUser once and returns ok", async () => {
    let calls = 0;
    let deletedId: string | null = null;
    const result = await deleteAuthUser("user-1", {
      auth: {
        admin: {
          deleteUser: async (userId) => {
            calls += 1;
            deletedId = userId;
            return { data: { user: null }, error: null };
          },
        },
      },
    });

    assert.deepEqual(result, { ok: true });
    assert.equal(calls, 1);
    assert.equal(deletedId, "user-1");
  });

  it("maps provider failures to a public error", async () => {
    const result = await deleteAuthUser("user-1", {
      auth: {
        admin: {
          deleteUser: async () => ({
            data: null,
            error: { message: "Database error deleting user" },
          }),
        },
      },
    });

    assert.deepEqual(result, {
      ok: false,
      error: "Could not delete your account.",
    });
  });
});
