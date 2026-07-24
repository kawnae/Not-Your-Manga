import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  ignoreBrowserAuthzHints,
  isAuthenticationRecent,
  latestInteractiveAuthAt,
  metadataClaimsAdmin,
  meetsRequiredAal,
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

describe("meetsRequiredAal", () => {
  it("enforces aal1 and aal2", () => {
    assert.equal(meetsRequiredAal("aal1", "aal1"), true);
    assert.equal(meetsRequiredAal("aal2", "aal1"), true);
    assert.equal(meetsRequiredAal("aal1", "aal2"), false);
    assert.equal(meetsRequiredAal("aal2", "aal2"), true);
  });
});

describe("browser hints and metadata", () => {
  it("ignores browser-supplied role or user ID values", () => {
    assert.equal(
      ignoreBrowserAuthzHints({
        role: "admin",
        userId: "attacker",
        user_metadata: { role: "admin" },
      }),
      null,
    );
  });

  it("detects metadata role claims without granting access", () => {
    assert.equal(metadataClaimsAdmin({ role: "admin" }), true);
    assert.equal(metadataClaimsAdmin({ role: "user" }), false);
  });
});
