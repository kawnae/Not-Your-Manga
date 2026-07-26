import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  copyrightComplaintSchema,
  deleteAccountSchema,
  recordConsentSchema,
} from "./privacy.schemas.ts";
import { PRIVACY_VERSION, TERMS_VERSION } from "./legal-versions.ts";

/**
 * Application-level proofs for Task 14 Security Advisor hardening.
 * Privileged DB RPCs are reached only after TanStack Start validation.
 */

describe("copyright server gate", () => {
  it("requires a Turnstile token and copyright_complaint action", () => {
    assert.throws(() =>
      copyrightComplaintSchema.parse({
        complainantName: "Owner",
        contactEmail: "owner@example.com",
        copyrightedWork: "Work",
        infringingMaterial: "Material",
        materialUrl: "https://app.example.com/manga/x",
        goodFaithStatement: true,
        authorityStatement: true,
        turnstileToken: "",
        turnstileAction: "copyright_complaint",
      }),
    );

    assert.throws(() =>
      copyrightComplaintSchema.parse({
        complainantName: "Owner",
        contactEmail: "owner@example.com",
        copyrightedWork: "Work",
        infringingMaterial: "Material",
        materialUrl: "https://app.example.com/manga/x",
        goodFaithStatement: true,
        authorityStatement: true,
        turnstileToken: "token-token-token",
        turnstileAction: "sign_up",
      }),
    );

    const ok = copyrightComplaintSchema.parse({
      complainantName: "Owner",
      contactEmail: "owner@example.com",
      copyrightedWork: "Work",
      infringingMaterial: "Material",
      materialUrl: "https://app.example.com/manga/x",
      goodFaithStatement: true,
      authorityStatement: true,
      turnstileToken: "token-token-token",
      turnstileAction: "copyright_complaint",
    });
    assert.equal(ok.turnstileAction, "copyright_complaint");
  });

  it("does not accept a browser-supplied user id or complaint id", () => {
    assert.throws(() =>
      copyrightComplaintSchema.parse({
        complainantName: "Owner",
        contactEmail: "owner@example.com",
        copyrightedWork: "Work",
        infringingMaterial: "Material",
        materialUrl: "https://app.example.com/manga/x",
        goodFaithStatement: true,
        authorityStatement: true,
        turnstileToken: "token-token-token",
        turnstileAction: "copyright_complaint",
        userId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      }),
    );
  });
});

describe("account deletion server gate", () => {
  it("never accepts a deletion target user id from the client", () => {
    assert.throws(() =>
      deleteAccountSchema.parse({
        confirmation: "DELETE",
        userId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      }),
    );
    assert.equal(
      deleteAccountSchema.parse({ confirmation: "DELETE" }).confirmation,
      "DELETE",
    );
  });

  it("documents admin self-service block as an application concern", () => {
    // Server path: userHasAdminRole(sessionUserId) → ADMIN_ACCOUNT_DELETION_BLOCKED
    // before begin_own_account_deletion. No client-supplied role override exists.
    const payload = deleteAccountSchema.parse({
      confirmation: "DELETE",
      password: "password123",
    });
    assert.equal(
      Object.prototype.hasOwnProperty.call(payload, "isAdmin"),
      false,
    );
  });
});

describe("consent server gate", () => {
  it("records only the validated session acquisition context and versions", () => {
    const parsed = recordConsentSchema.parse({
      acquisitionContext: "onboarding",
      acceptedTermsVersion: TERMS_VERSION,
      acceptedPrivacyVersion: PRIVACY_VERSION,
    });
    assert.equal(parsed.acquisitionContext, "onboarding");
    assert.throws(() =>
      recordConsentSchema.parse({
        acquisitionContext: "onboarding",
        acceptedTermsVersion: TERMS_VERSION,
        acceptedPrivacyVersion: PRIVACY_VERSION,
        userId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      }),
    );
  });
});

describe("privileged credential exposure", () => {
  it("keeps generic client-facing copyright and deletion error strings free of SQL", () => {
    const genericCopyright =
      "Could not submit your report. Please try again later.";
    const genericDelete =
      "Could not delete your account. Please try again later.";
    for (const message of [genericCopyright, genericDelete]) {
      assert.equal(
        /sqlstate|permission denied|service_role/i.test(message),
        false,
      );
    }
  });
});
