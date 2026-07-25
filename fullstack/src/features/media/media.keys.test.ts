import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildFinalCoverKey,
  buildStagingCoverKey,
  buildStagingPageKey,
} from "./media.keys.ts";

const MANGA_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UPLOAD_ID = "11111111-1111-4111-8111-111111111111";
const CHAPTER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const COVER_ID = "33333333-3333-4333-8333-333333333333";

describe("media object keys", () => {
  it("builds staging cover keys without original filenames", () => {
    const result = buildStagingCoverKey({
      mangaId: MANGA_ID,
      uploadId: UPLOAD_ID,
      mime: "image/jpeg",
    });
    assert.ok("key" in result);
    assert.equal(result.key, `staging/covers/${MANGA_ID}/${UPLOAD_ID}.jpg`);
    assert.equal(result.key.includes("cover.jpg"), false);
  });

  it("rejects non-uuid manga ids", () => {
    const result = buildStagingCoverKey({
      mangaId: "../etc/passwd",
      uploadId: UPLOAD_ID,
      mime: "image/png",
    });
    assert.ok("error" in result);
  });

  it("builds final page keys under chapters prefix", () => {
    const staging = buildStagingPageKey({
      chapterId: CHAPTER_ID,
      uploadId: "22222222-2222-4222-8222-222222222222",
      mime: "image/webp",
    });
    assert.ok("key" in staging);
    assert.match(staging.key, /^staging\/pages\//);

    const finalKey = buildFinalCoverKey({
      mangaId: MANGA_ID,
      coverId: COVER_ID,
      mime: "image/webp",
    });
    assert.ok("key" in finalKey);
    assert.match(finalKey.key, /^covers\//);
  });
});
