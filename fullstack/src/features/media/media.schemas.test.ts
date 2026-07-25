import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { MAX_COVER_BYTES, MAX_PAGES_PER_BATCH } from "./media.constants.ts";
import {
  createChapterPageUploadIntentSchema,
  createCoverUploadIntentSchema,
  finalizeCoverUploadSchema,
} from "./media.schemas.ts";
import { createPresignedPutUrl, createMemoryR2Adapter } from "./r2.server.ts";

const MANGA_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const COVER_ID = "33333333-3333-4333-8333-333333333333";
const CHAPTER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("media schemas", () => {
  it("accepts a valid cover upload intent", () => {
    const parsed = createCoverUploadIntentSchema.parse({
      mangaId: MANGA_ID,
      fileName: "cover.webp",
      contentType: "image/webp",
      byteSize: 1024,
      activateOnReady: true,
    });
    assert.equal(parsed.contentType, "image/webp");
  });

  it("rejects oversized covers and path-like filenames", () => {
    assert.throws(() =>
      createCoverUploadIntentSchema.parse({
        mangaId: MANGA_ID,
        fileName: "../evil.jpg",
        contentType: "image/jpeg",
        byteSize: 100,
      }),
    );
    assert.throws(() =>
      createCoverUploadIntentSchema.parse({
        mangaId: MANGA_ID,
        fileName: "cover.jpg",
        contentType: "image/jpeg",
        byteSize: MAX_COVER_BYTES + 1,
      }),
    );
  });

  it("rejects duplicate page numbers and oversized batches", () => {
    assert.throws(() =>
      createChapterPageUploadIntentSchema.parse({
        chapterId: CHAPTER_ID,
        files: [
          {
            clientId: "a",
            fileName: "1.jpg",
            contentType: "image/jpeg",
            byteSize: 10,
            pageNumber: 1,
          },
          {
            clientId: "b",
            fileName: "2.jpg",
            contentType: "image/jpeg",
            byteSize: 10,
            pageNumber: 1,
          },
        ],
      }),
    );

    const tooMany = Array.from({ length: MAX_PAGES_PER_BATCH + 1 }, (_, i) => ({
      clientId: String(i),
      fileName: `${i}.jpg`,
      contentType: "image/jpeg" as const,
      byteSize: 10,
      pageNumber: i + 1,
    }));
    assert.throws(() =>
      createChapterPageUploadIntentSchema.parse({
        chapterId: CHAPTER_ID,
        files: tooMany,
      }),
    );
  });

  it("finalize schema does not accept object keys or credentials", () => {
    const parsed = finalizeCoverUploadSchema.parse({
      coverId: COVER_ID,
    });
    assert.deepEqual(Object.keys(parsed).sort(), ["coverId"]);
    assert.throws(() =>
      finalizeCoverUploadSchema.parse({
        coverId: COVER_ID,
        objectKey: "covers/x",
        accessKeyId: "AKIA",
      }),
    );
  });
});

describe("presigned PUT URLs", () => {
  it("signs Content-Type and uses short expiry without embedding secrets", async () => {
    const result = await createPresignedPutUrl({
      config: {
        accountId: "acct",
        bucketName: "not-your-manga-media",
        accessKeyId: "AKIA_TEST_KEY",
        secretAccessKey: "secret_test_value_do_not_ship",
      },
      objectKey:
        "staging/covers/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111.jpg",
      contentType: "image/jpeg",
      expiresInSeconds: 300,
    });
    assert.ok("uploadUrl" in result);
    assert.match(result.uploadUrl, /X-Amz-Expires=300/);
    assert.match(result.uploadUrl, /X-Amz-Signature=/);
    // Access Key ID may appear in the credential query; the secret must never appear.
    assert.equal(
      result.uploadUrl.includes("secret_test_value_do_not_ship"),
      false,
    );
  });
});

describe("memory R2 adapter", () => {
  it("supports head, ranged read, copy, and delete", async () => {
    const adapter = createMemoryR2Adapter(
      new Map([
        [
          "staging/a.jpg",
          {
            body: new Uint8Array([1, 2, 3, 4, 5]),
            contentType: "image/jpeg",
            etag: "abc",
          },
        ],
      ]),
    );
    const head = await adapter.head("staging/a.jpg");
    assert.equal(head?.size, 5);
    const range = await adapter.getRange("staging/a.jpg", 1, 2);
    assert.deepEqual(range, new Uint8Array([2, 3]));
    await adapter.copy("staging/a.jpg", "covers/a.jpg");
    assert.ok(await adapter.head("covers/a.jpg"));
    await adapter.delete("staging/a.jpg");
    assert.equal(await adapter.head("staging/a.jpg"), null);
  });
});
