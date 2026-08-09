import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  isOwnedProfileMediaKey,
  profileMediaObjectKey,
  profileMediaUrl,
} from "./profile-media.ts";
import {
  ProfileMediaValidationError,
  validateProfileImage,
} from "./profile-media.validation.ts";

function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe("profile media boundaries", () => {
  it("builds user-scoped versioned keys and same-origin URLs", () => {
    const key = profileMediaObjectKey({
      userId: "11111111-1111-4111-8111-111111111111",
      kind: "avatar",
      version: "version-1",
      mimeType: "image/png",
    });
    assert.equal(
      key,
      "profiles/11111111-1111-4111-8111-111111111111/avatars/version-1.png",
    );
    assert.equal(
      isOwnedProfileMediaKey(
        key,
        "11111111-1111-4111-8111-111111111111",
        "avatar",
      ),
      true,
    );
    assert.equal(
      profileMediaUrl("user-id", "cover", 2),
      "/media/profiles/user-id/cover?v=2",
    );
  });

  it("sniffs supported bytes rather than trusting the MIME label", () => {
    assert.deepEqual(
      validateProfileImage({
        bytes: pngHeader(640, 640),
        declaredMimeType: "image/png",
        kind: "avatar",
      }),
      { mimeType: "image/png", width: 640, height: 640 },
    );
    assert.throws(
      () =>
        validateProfileImage({
          bytes: pngHeader(640, 640),
          declaredMimeType: "image/jpeg",
          kind: "avatar",
        }),
      ProfileMediaValidationError,
    );
  });

  it("enforces purpose-specific minimum dimensions", () => {
    assert.throws(
      () =>
        validateProfileImage({
          bytes: pngHeader(320, 120),
          declaredMimeType: "image/png",
          kind: "cover",
        }),
      /at least 640 × 180/,
    );
  });
});
