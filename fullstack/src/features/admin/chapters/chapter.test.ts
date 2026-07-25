import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  createAdminChapterInputSchema,
  deleteAdminChapterInputSchema,
  listAdminChaptersInputSchema,
} from "./chapter.schemas.ts";
import {
  duplicateChapterError,
  chapterMediaBlocksDeletionError,
} from "./chapter.errors.ts";
import {
  mapCatalogueDbError,
  mapRpcException,
} from "../catalogue/catalogue.db-map.ts";

describe("admin chapter schemas", () => {
  it("rejects actor fields on create", () => {
    const result = createAdminChapterInputSchema.safeParse({
      mangaId: "00000000-0000-0000-0000-000000000001",
      chapterNumber: 1,
      title: "Start",
      volumeNumber: null,
      publicationStatus: "draft",
      created_by: "00000000-0000-0000-0000-000000000099",
    });
    assert.equal(result.success, false);
  });

  it("limits page size", () => {
    assert.equal(
      listAdminChaptersInputSchema.safeParse({ page: 1, pageSize: 51 }).success,
      false,
    );
  });

  it("requires uuid for delete", () => {
    assert.equal(
      deleteAdminChapterInputSchema.safeParse({ id: "bad" }).success,
      false,
    );
  });
});

describe("chapter error mapping", () => {
  it("maps duplicate chapter numbers", () => {
    const error = mapCatalogueDbError(
      {
        code: "23505",
        message:
          'duplicate key value violates unique constraint "chapters_manga_number_unique"',
      },
      "chapter",
    );
    assert.equal(error.code, duplicateChapterError().code);
    assert.equal(error.field, "chapterNumber");
  });

  it("maps chapter media block", () => {
    const error = mapRpcException(
      { message: "media_blocks_deletion" },
      "chapter",
    );
    assert.equal(error.code, chapterMediaBlocksDeletionError().code);
    assert.match(error.message, /page records/);
  });
});
