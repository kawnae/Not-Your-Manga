import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  CONTACT_PLACEHOLDER,
  displayContactEmail,
  getPublicContactConfig,
} from "./contact-config.ts";
import { PRIVACY_VERSION, TERMS_VERSION } from "./legal-versions.ts";
import {
  copyrightComplaintSchema,
  deleteAccountSchema,
  exportContainsForbiddenKeys,
  filterOwnedRows,
  recordConsentSchema,
  type PersonalDataExport,
} from "./privacy.schemas.ts";

describe("legal versions", () => {
  it("exposes stable version constants", () => {
    assert.equal(TERMS_VERSION, "2026-07-27");
    assert.equal(PRIVACY_VERSION, "2026-07-27");
  });
});

describe("consent schema", () => {
  it("records only current document versions", () => {
    const parsed = recordConsentSchema.parse({
      acquisitionContext: "signup",
      acceptedTermsVersion: TERMS_VERSION,
      acceptedPrivacyVersion: PRIVACY_VERSION,
    });
    assert.equal(parsed.acquisitionContext, "signup");
  });

  it("rejects future or unknown versions", () => {
    assert.throws(() =>
      recordConsentSchema.parse({
        acquisitionContext: "signup",
        acceptedTermsVersion: "2099-01-01",
        acceptedPrivacyVersion: PRIVACY_VERSION,
      }),
    );
  });
});

describe("account deletion schema", () => {
  it("requires typed DELETE confirmation", () => {
    assert.equal(
      deleteAccountSchema.parse({ confirmation: "DELETE" }).confirmation,
      "DELETE",
    );
    assert.throws(() => deleteAccountSchema.parse({ confirmation: "delete" }));
    assert.throws(() =>
      deleteAccountSchema.parse({ confirmation: "DELETE", userId: "x" }),
    );
  });
});

describe("personal data export helpers", () => {
  it("filters to the session user only", () => {
    const rows = filterOwnedRows(
      [
        { userId: "a", mangaId: "1" },
        { userId: "b", mangaId: "2" },
        { userId: "a", mangaId: "3" },
      ],
      "a",
    );
    assert.deepEqual(
      rows.map((row) => row.mangaId),
      ["1", "3"],
    );
  });

  it("detects forbidden secret-like keys", () => {
    const payload = {
      account: { email: "a@example.com" },
      nested: { refresh_token: "secret" },
    };
    const hits = exportContainsForbiddenKeys(payload);
    assert.ok(hits.some((hit) => hit.includes("refresh_token")));
  });

  it("allows a clean export payload", () => {
    const payload: PersonalDataExport = {
      schemaVersion: "1.0",
      exportedAt: "2026-07-27T00:00:00.000Z",
      account: {
        username: "reader",
        displayName: "Reader",
        email: "reader@example.com",
        profileCreatedAt: null,
        profileUpdatedAt: null,
      },
      ratings: [],
      bookmarks: [],
      readingProgress: [],
      comments: [],
      legalConsent: [],
      notificationPreferences: null,
    };
    assert.deepEqual(exportContainsForbiddenKeys(payload), []);
  });
});

describe("copyright complaint schema", () => {
  it("requires statements and http(s) URL", () => {
    const parsed = copyrightComplaintSchema.parse({
      complainantName: "Owner",
      contactEmail: "owner@example.com",
      copyrightedWork: "Work",
      infringingMaterial: "Chapter",
      materialUrl: "https://app.example.com/manga/x",
      goodFaithStatement: true,
      authorityStatement: true,
      turnstileToken: "token-token-token",
      turnstileAction: "copyright_complaint",
    });
    assert.equal(parsed.complainantName, "Owner");

    assert.throws(() =>
      copyrightComplaintSchema.parse({
        complainantName: "Owner",
        contactEmail: "owner@example.com",
        copyrightedWork: "Work",
        infringingMaterial: "Chapter",
        materialUrl: "javascript:alert(1)",
        goodFaithStatement: true,
        authorityStatement: true,
        turnstileToken: "token-token-token",
        turnstileAction: "copyright_complaint",
      }),
    );
  });
});

describe("public contact configuration", () => {
  it("shows owner-review placeholders when unset", () => {
    const config = getPublicContactConfig();
    const privacy = displayContactEmail(
      config.privacyEmail,
      config.placeholders.privacy,
    );
    if (!config.privacyEmail) {
      assert.equal(privacy.isPlaceholder, true);
      assert.equal(privacy.display, CONTACT_PLACEHOLDER.privacy);
    }
  });
});
