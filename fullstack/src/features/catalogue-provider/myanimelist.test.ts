import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { normalizedMangaSchema } from "./provider.schemas.ts";
import {
  MyAnimeListCatalogueProvider,
  normalizeMyAnimeListManga,
} from "./myanimelist.server.ts";
import { CatalogueProviderError } from "./provider.types.ts";

const mangaFixture = {
  id: 13,
  title: "One Piece",
  main_picture: {
    medium: "https://cdn.myanimelist.net/images/manga/2/253146.jpg",
    large: "https://cdn.myanimelist.net/images/manga/2/253146l.jpg",
  },
  alternative_titles: {
    synonyms: ["OP"],
    en: "One Piece",
    ja: "ONE PIECE",
  },
  start_date: "1997-07-22",
  synopsis: "A pirate adventure.",
  media_type: "manga",
  status: "currently_publishing",
  genres: [{ id: 1, name: "Action" }],
  num_volumes: 111,
  num_chapters: 0,
  authors: [
    {
      node: { id: 1, first_name: "Eiichiro", last_name: "Oda" },
      role: "Story & Art",
    },
    {
      node: { id: 2, first_name: "Test", last_name: "Writer" },
      role: "Story",
    },
  ],
  updated_at: "2026-01-02T03:04:05+00:00",
};

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("MyAnimeList catalogue adapter", () => {
  it("normalizes MAL manga without exposing provider payload fields", () => {
    const item = normalizedMangaSchema.parse(
      normalizeMyAnimeListManga(mangaFixture),
    );
    assert.equal(item.source, "myanimelist");
    assert.equal(item.externalId, "13");
    assert.equal(item.releaseYear, 1997);
    assert.equal(item.totalChapters, null);
    assert.deepEqual(item.authors, ["Eiichiro Oda", "Test Writer"]);
    assert.deepEqual(item.artists, ["Eiichiro Oda"]);
    assert.equal("main_picture" in item, false);
  });

  it("maps provider formats and statuses to supported tracker values", () => {
    assert.equal(
      normalizeMyAnimeListManga({ ...mangaFixture, media_type: "manhwa" })
        .mangaType,
      "manhwa",
    );
    assert.equal(
      normalizeMyAnimeListManga({ ...mangaFixture, media_type: "manhua" })
        .mangaType,
      "manhua",
    );
    assert.equal(
      normalizeMyAnimeListManga({ ...mangaFixture, media_type: "light_novel" })
        .mangaType,
      "manga",
    );
    assert.equal(
      normalizeMyAnimeListManga({ ...mangaFixture, status: "finished" })
        .seriesStatus,
      "completed",
    );
    assert.equal(
      normalizeMyAnimeListManga({ ...mangaFixture, status: "on_hiatus" })
        .seriesStatus,
      "hiatus",
    );
    assert.equal(
      normalizeMyAnimeListManga({ ...mangaFixture, status: "discontinued" })
        .seriesStatus,
      "cancelled",
    );
  });

  it("uses the server-only client ID header and translates pagination", async () => {
    let requestUrl = "";
    let clientId = "";
    const provider = new MyAnimeListCatalogueProvider("private-client-id", {
      maxAttempts: 1,
      fetchImpl: async (input, init) => {
        requestUrl = String(input);
        clientId = new Headers(init?.headers).get("X-MAL-CLIENT-ID") ?? "";
        return jsonResponse({
          data: [{ node: mangaFixture }],
          paging: { next: "https://api.myanimelist.net/v2/manga?offset=24" },
        });
      },
    });
    const page = await provider.search({
      query: "piece",
      page: 2,
      pageSize: 12,
    });
    const parsedUrl = new URL(requestUrl);
    assert.equal(parsedUrl.origin, "https://api.myanimelist.net");
    assert.equal(parsedUrl.searchParams.get("q"), "piece");
    assert.equal(parsedUrl.searchParams.get("offset"), "12");
    assert.equal(clientId, "private-client-id");
    assert.equal(page.hasNextPage, true);
    assert.equal(page.total, null);
  });

  it("rejects malformed provider responses with a stable error", async () => {
    const provider = new MyAnimeListCatalogueProvider("client-id", {
      maxAttempts: 1,
      fetchImpl: async () => jsonResponse({ data: "not-an-array" }),
    });
    await assert.rejects(
      provider.browse({ page: 1, pageSize: 12 }),
      (error: unknown) =>
        error instanceof CatalogueProviderError &&
        error.code === "PROVIDER_BAD_RESPONSE",
    );
  });

  it("accepts missing optional MAL metadata", () => {
    const item = normalizeMyAnimeListManga({ id: 99, title: "Sparse title" });
    assert.equal(item.coverUrl, null);
    assert.equal(item.releaseYear, null);
    assert.deepEqual(item.genres, []);
    assert.deepEqual(item.authors, []);
  });

  it("fails closed when the client ID is missing", () => {
    assert.throws(
      () => new MyAnimeListCatalogueProvider("  "),
      (error: unknown) =>
        error instanceof CatalogueProviderError &&
        error.code === "PROVIDER_NOT_CONFIGURED",
    );
  });
});
