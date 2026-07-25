import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  changeMangaPublicationStatusInputSchema,
  createAdminMangaInputSchema,
  createGenreInputSchema,
  deleteAdminMangaInputSchema,
  listAdminMangaInputSchema,
  updateAdminMangaInputSchema,
} from "./catalogue.schemas.ts";
import {
  duplicateSlugError,
  mangaMediaBlocksDeletionError,
  isCatalogueError,
} from "./catalogue.errors.ts";
import { mapCatalogueDbError, mapRpcException } from "./catalogue.db-map.ts";
import {
  keysInvalidatedByChapterMutation,
  keysInvalidatedByMangaCreate,
  keysInvalidatedByMangaDelete,
  keysInvalidatedByMangaUpdate,
} from "./catalogue.query-keys.ts";

describe("admin catalogue schemas", () => {
  it("rejects unknown fields and actor ids on create", () => {
    const result = createAdminMangaInputSchema.safeParse({
      slug: "sakura",
      title: "Sakura",
      alternativeTitles: [],
      synopsis: "A story.",
      author: "Author",
      artist: null,
      serialization: null,
      mangaType: "manga",
      seriesStatus: "ongoing",
      publicationStatus: "draft",
      releaseYear: 2024,
      genreIds: [1],
      created_by: "00000000-0000-0000-0000-000000000001",
      role: "admin",
    });

    assert.equal(result.success, false);
  });

  it("enforces pagination limits", () => {
    const tooBig = listAdminMangaInputSchema.safeParse({
      page: 1,
      pageSize: 100,
    });
    assert.equal(tooBig.success, false);

    const ok = listAdminMangaInputSchema.parse({
      page: 2,
      pageSize: 10,
      sort: "title",
    });
    assert.equal(ok.pageSize, 10);
    assert.equal(ok.sort, "title");
  });

  it("requires uuid for update and delete", () => {
    assert.equal(
      updateAdminMangaInputSchema.safeParse({
        id: "not-a-uuid",
        slug: "sakura",
        title: "Sakura",
        alternativeTitles: [],
        synopsis: "A story.",
        author: "Author",
        mangaType: "manga",
        seriesStatus: "ongoing",
        publicationStatus: "draft",
        genreIds: [],
      }).success,
      false,
    );

    assert.equal(
      deleteAdminMangaInputSchema.safeParse({
        id: "00000000-0000-0000-0000-000000000001",
        confirmationTitle: "Sakura",
      }).success,
      true,
    );

    assert.equal(
      changeMangaPublicationStatusInputSchema.safeParse({
        id: "00000000-0000-0000-0000-000000000001",
        publicationStatus: "archived",
      }).success,
      true,
    );
  });

  it("validates genre create input", () => {
    assert.equal(
      createGenreInputSchema.safeParse({
        name: "Horror",
        slug: "Horror",
      }).success,
      false,
    );
    assert.equal(
      createGenreInputSchema.safeParse({
        name: "Horror",
        slug: "horror",
      }).success,
      true,
    );
  });
});

describe("catalogue error mapping", () => {
  it("maps duplicate slug uniquely", () => {
    const error = mapCatalogueDbError(
      {
        code: "23505",
        message:
          'duplicate key value violates unique constraint "manga_slug_unique"',
      },
      "manga",
    );
    assert.equal(error.code, duplicateSlugError().code);
    assert.equal(error.field, "slug");
  });

  it("maps media blocked deletion from rpc text", () => {
    const error = mapRpcException(
      { message: "media_blocks_deletion" },
      "manga",
    );
    assert.equal(error.code, mangaMediaBlocksDeletionError().code);
    assert.match(error.message, /media records/);
    assert.equal(isCatalogueError(error), true);
  });
});

describe("query key invalidation helpers", () => {
  it("covers create/update/delete/chapter cases", () => {
    assert.deepEqual(keysInvalidatedByMangaCreate(), {
      overview: true,
      mangaLists: true,
      genres: false,
    });
    assert.equal(keysInvalidatedByMangaUpdate(true).overview, true);
    assert.equal(keysInvalidatedByMangaUpdate(false).overview, false);
    assert.equal(keysInvalidatedByMangaDelete().chapterLists, true);
    assert.equal(keysInvalidatedByChapterMutation().overview, true);
  });
});
