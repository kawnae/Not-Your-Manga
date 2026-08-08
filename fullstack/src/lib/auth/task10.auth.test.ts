import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  forgotPasswordSchema,
  mfaEnrollSchema,
  mfaVerifySchema,
  resendConfirmationSchema,
  signOutScopeSchema,
  updateRecoveryPasswordSchema,
} from "./schemas.ts";
import {
  GENERIC_CONFIRMATION_RESENT,
  GENERIC_PASSWORD_RESET_SENT,
  PASSWORD_UPDATED_MESSAGE,
} from "./types.ts";
import {
  decideAuthCallbackDestination,
  decideMfaTransitionAccess,
  decideRecoveryRouteAccess,
  safeMfaReturnPath,
  safeReturnPath,
} from "./route-access.ts";

describe("auth schemas", () => {
  it("normalizes emails and rejects unknown fields", () => {
    assert.equal(
      resendConfirmationSchema.parse({
        email: "  Ada@Example.COM ",
        turnstileToken: "token",
        turnstileAction: "resend_confirmation",
      }).email,
      "ada@example.com",
    );
    assert.equal(
      forgotPasswordSchema.parse({
        email: "Reader@Example.com",
        turnstileToken: "token",
        turnstileAction: "forgot_password",
      }).email,
      "reader@example.com",
    );
    assert.throws(() =>
      forgotPasswordSchema.parse({
        email: "a@b.com",
        turnstileToken: "token",
        turnstileAction: "forgot_password",
        userId: "nope",
      }),
    );
    assert.throws(() =>
      resendConfirmationSchema.parse({
        email: "a@b.com",
        turnstileToken: "token",
        turnstileAction: "resend_confirmation",
        role: "admin",
      }),
    );
  });

  it("keeps OTP codes as strings with leading zeroes", () => {
    const parsed = mfaVerifySchema.parse({
      factorId: "factor-1",
      challengeId: "challenge-1",
      code: "012345",
    });
    assert.equal(parsed.code, "012345");
    assert.equal(typeof parsed.code, "string");
    assert.throws(() =>
      mfaVerifySchema.parse({
        factorId: "factor-1",
        challengeId: "challenge-1",
        code: 12345,
      }),
    );
    assert.throws(() =>
      mfaVerifySchema.parse({
        factorId: "factor-1",
        challengeId: "challenge-1",
        code: "012345",
        aal: "aal2",
      }),
    );
  });

  it("allows optional enrollment device names without user id fields", () => {
    assert.deepEqual(mfaEnrollSchema.parse({}), {});
    assert.deepEqual(
      mfaEnrollSchema.parse({ friendlyName: " Backup Authenticator " }),
      { friendlyName: "Backup Authenticator" },
    );
    assert.throws(() =>
      mfaEnrollSchema.parse({
        friendlyName: "Phone",
        userId: "attacker",
      }),
    );
  });

  it("rejects mismatched recovery passwords and unknown fields", () => {
    assert.throws(() =>
      updateRecoveryPasswordSchema.parse({
        password: "password1!",
        confirmPassword: "password9!",
      }),
    );
    assert.deepEqual(
      updateRecoveryPasswordSchema.parse({
        password: "password1!",
        confirmPassword: "password1!",
      }),
      {
        password: "password1!",
        confirmPassword: "password1!",
      },
    );
    assert.throws(() =>
      updateRecoveryPasswordSchema.parse({
        password: "password1!",
        confirmPassword: "password1!",
        userId: "attacker",
      }),
    );
    assert.throws(() =>
      updateRecoveryPasswordSchema.parse({
        password: "password",
        confirmPassword: "password",
      }),
    );
  });

  it("defaults ordinary logout scope to local and accepts global", () => {
    assert.equal(signOutScopeSchema.parse({}).scope, "local");
    assert.equal(signOutScopeSchema.parse({ scope: "local" }).scope, "local");
    assert.equal(signOutScopeSchema.parse({ scope: "global" }).scope, "global");
  });
});

describe("generic recovery and confirmation messages", () => {
  it("does not reveal account existence", () => {
    assert.match(GENERIC_PASSWORD_RESET_SENT, /If an account exists/i);
    assert.match(GENERIC_CONFIRMATION_RESENT, /If that email/i);
    assert.match(PASSWORD_UPDATED_MESSAGE, /password was updated/i);
  });
});

describe("recovery and MFA route decisions", () => {
  it("sends signed-out recovery users to forgot-password", () => {
    assert.deepEqual(decideRecoveryRouteAccess("signed_out"), {
      action: "redirect",
      to: "/forgot-password",
    });
    assert.equal(decideRecoveryRouteAccess("complete_user").action, "allow");
  });

  it("rejects signed-out MFA transition users", () => {
    assert.equal(decideMfaTransitionAccess("signed_out").action, "redirect");
    assert.equal(decideMfaTransitionAccess("complete_admin").action, "allow");
  });

  it("routes MFA challenge destinations without allowing /auth loops", () => {
    assert.deepEqual(
      decideAuthCallbackDestination({
        profileComplete: true,
        nextCandidate: "/admin",
        mfa: "challenge",
      }),
      {
        action: "redirect",
        to: "/auth/mfa",
        search: { next: "/admin", mode: "challenge" },
      },
    );
    assert.deepEqual(
      decideAuthCallbackDestination({
        profileComplete: true,
        nextCandidate: "/library",
        mfa: "enroll",
      }),
      {
        action: "redirect",
        to: "/settings",
        search: { tab: "security", enroll: "1" },
      },
    );
    assert.equal(safeMfaReturnPath("/auth/mfa", "/library"), "/library");
    assert.equal(
      safeReturnPath("/auth/update-password", "/library"),
      "/library",
    );
    assert.equal(safeReturnPath("/forgot-password", "/library"), "/library");
  });
});
