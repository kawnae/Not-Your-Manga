import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  decideAdminAalGate,
  decidePostAuthMfa,
  ignoreBrowserAuthzHints,
  isAuthenticationRecent,
  isRecoveryAuthenticationRecent,
  latestInteractiveAuthAt,
  latestRecoveryAuthAt,
  metadataClaimsAdmin,
  meetsRequiredAal,
  RECOVERY_SESSION_MAX_AGE_SECONDS,
} from "./authorize.logic.ts";

describe("latestInteractiveAuthAt", () => {
  const now = 1_700_000_000;

  it("uses amr timestamps and ignores token_refresh", () => {
    const latest = latestInteractiveAuthAt(
      [
        { method: "token_refresh", timestamp: now - 10 },
        { method: "password", timestamp: now - 120 },
      ],
      now,
    );
    assert.equal(latest, now - 120);
  });

  it("rejects missing, malformed, and future timestamps", () => {
    assert.equal(latestInteractiveAuthAt([], now), null);
    assert.equal(latestInteractiveAuthAt([{ method: "password" }], now), null);
    assert.equal(
      latestInteractiveAuthAt(
        [{ method: "password", timestamp: "not-a-number" }],
        now,
      ),
      null,
    );
    assert.equal(
      latestInteractiveAuthAt(
        [{ method: "password", timestamp: now + 10_000 }],
        now,
      ),
      null,
    );
  });
});

describe("isAuthenticationRecent", () => {
  const now = 1_700_000_000;

  it("accepts a recent verified authentication event", () => {
    assert.equal(
      isAuthenticationRecent({
        amr: [{ method: "password", timestamp: now - 30 }],
        maximumAgeSeconds: 60,
        nowSeconds: now,
      }),
      true,
    );
  });

  it("does not treat token refresh as recent authentication", () => {
    assert.equal(
      isAuthenticationRecent({
        amr: [{ method: "token_refresh", timestamp: now - 5 }],
        maximumAgeSeconds: 60,
        nowSeconds: now,
      }),
      false,
    );
  });

  it("rejects old authentication", () => {
    assert.equal(
      isAuthenticationRecent({
        amr: [{ method: "oauth", timestamp: now - 3_600 }],
        maximumAgeSeconds: 300,
        nowSeconds: now,
      }),
      false,
    );
  });
});

describe("recovery AMR detection", () => {
  const now = 1_700_000_000;

  it("accepts a recent recovery method", () => {
    assert.equal(
      isRecoveryAuthenticationRecent({
        amr: [{ method: "recovery", timestamp: now - 60 }],
        nowSeconds: now,
      }),
      true,
    );
    assert.equal(
      latestRecoveryAuthAt([{ method: "recovery", timestamp: now - 10 }], now),
      now - 10,
    );
  });

  it("rejects password-only, oauth-only, and token_refresh sessions", () => {
    assert.equal(
      isRecoveryAuthenticationRecent({
        amr: [{ method: "password", timestamp: now - 10 }],
        nowSeconds: now,
      }),
      false,
    );
    assert.equal(
      isRecoveryAuthenticationRecent({
        amr: [{ method: "oauth", timestamp: now - 10 }],
        nowSeconds: now,
      }),
      false,
    );
    assert.equal(
      isRecoveryAuthenticationRecent({
        amr: [{ method: "token_refresh", timestamp: now - 5 }],
        nowSeconds: now,
      }),
      false,
    );
  });

  it("fails closed on missing, string-only, or expired recovery AMR", () => {
    assert.equal(
      isRecoveryAuthenticationRecent({ amr: null, nowSeconds: now }),
      false,
    );
    assert.equal(
      isRecoveryAuthenticationRecent({
        amr: ["recovery"],
        nowSeconds: now,
      }),
      false,
    );
    assert.equal(
      isRecoveryAuthenticationRecent({
        amr: [
          {
            method: "recovery",
            timestamp: now - RECOVERY_SESSION_MAX_AGE_SECONDS - 1,
          },
        ],
        nowSeconds: now,
      }),
      false,
    );
  });
});

describe("meetsRequiredAal", () => {
  it("enforces aal1 and aal2", () => {
    assert.equal(meetsRequiredAal("aal1", "aal1"), true);
    assert.equal(meetsRequiredAal("aal2", "aal1"), true);
    assert.equal(meetsRequiredAal("aal1", "aal2"), false);
    assert.equal(meetsRequiredAal("aal2", "aal2"), true);
  });
});

describe("post-auth MFA and admin AAL gates", () => {
  it("continues when already at aal2", () => {
    assert.deepEqual(
      decidePostAuthMfa({
        isAdmin: true,
        currentLevel: "aal2",
        nextLevel: "aal2",
        verifiedFactorCount: 1,
      }),
      { action: "continue" },
    );
  });

  it("requires admin enrollment when no verified factor exists", () => {
    assert.deepEqual(
      decidePostAuthMfa({
        isAdmin: true,
        currentLevel: "aal1",
        nextLevel: "aal1",
        verifiedFactorCount: 0,
      }),
      { action: "enroll" },
    );
    assert.deepEqual(
      decideAdminAalGate({
        isAdmin: true,
        currentLevel: "aal1",
        verifiedFactorCount: 0,
      }),
      { status: "enroll" },
    );
  });

  it("challenges when aal1 with next aal2 and verified factors", () => {
    assert.deepEqual(
      decidePostAuthMfa({
        isAdmin: false,
        currentLevel: "aal1",
        nextLevel: "aal2",
        verifiedFactorCount: 1,
      }),
      { action: "challenge" },
    );
    assert.deepEqual(
      decideAdminAalGate({
        isAdmin: true,
        currentLevel: "aal1",
        verifiedFactorCount: 2,
      }),
      { status: "challenge" },
    );
  });

  it("allows aal2 admins and forbids non-admins", () => {
    assert.deepEqual(
      decideAdminAalGate({
        isAdmin: true,
        currentLevel: "aal2",
        verifiedFactorCount: 1,
      }),
      { status: "ok" },
    );
    assert.deepEqual(
      decideAdminAalGate({
        isAdmin: false,
        currentLevel: "aal2",
        verifiedFactorCount: 1,
      }),
      { status: "forbidden" },
    );
  });

  it("leaves MFA optional for non-admins without factors", () => {
    assert.deepEqual(
      decidePostAuthMfa({
        isAdmin: false,
        currentLevel: "aal1",
        nextLevel: "aal1",
        verifiedFactorCount: 0,
      }),
      { action: "continue" },
    );
  });
});

describe("browser hints and metadata", () => {
  it("ignores browser-supplied role, user ID, or AAL values", () => {
    assert.equal(
      ignoreBrowserAuthzHints({
        role: "admin",
        userId: "attacker",
        user_metadata: { role: "admin" },
        aal: "aal2",
      }),
      null,
    );
  });

  it("detects metadata role claims without granting access", () => {
    assert.equal(metadataClaimsAdmin({ role: "admin" }), true);
    assert.equal(metadataClaimsAdmin({ role: "user" }), false);
  });
});
