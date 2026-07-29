import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const srcRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

function readSrc(relativePath: string): string {
  return readFileSync(join(srcRoot, relativePath), "utf8");
}

describe("discover routes", () => {
  const thisWeek = readSrc("routes/discover.this-week.tsx");
  const random = readSrc("routes/discover.random.tsx");
  const repository = readSrc(
    "features/catalogue/public-catalogue.repository.server.ts",
  );

  it("disables route preloading for discover redirects", () => {
    assert.match(thisWeek, /preload:\s*false/);
    assert.match(random, /preload:\s*false/);
  });

  it("redirects with history replacement to manga details", () => {
    for (const source of [thisWeek, random]) {
      assert.match(source, /replace:\s*true/);
      assert.match(source, /to: "\/manga\/\$slug"/);
    }
  });

  it("falls back safely when the catalogue is empty", () => {
    for (const source of [thisWeek, random]) {
      assert.match(source, /to: "\/browse"/);
      assert.match(source, /search: \{ page: 1 \}/);
    }
  });

  it("marks discover routes as noindex", () => {
    assert.match(thisWeek, /NOINDEX_ROBOTS/);
    assert.match(random, /NOINDEX_ROBOTS/);
  });

  it("selects this week by manga publication date, not chapter date", () => {
    assert.match(repository, /getLatestPublishedMangaSlug/);
    assert.match(repository, /order\("published_at", \{ ascending: false/);
    assert.match(repository, /order\("created_at", \{ ascending: false/);
    assert.doesNotMatch(
      repository.slice(repository.indexOf("getLatestPublishedMangaSlug")),
      /latestChapter/,
    );
  });

  it("selects random published manga server-side via offset", () => {
    assert.match(repository, /getRandomPublishedMangaSlug/);
    assert.match(repository, /Math\.floor\(Math\.random\(\) \* count\)/);
    assert.match(repository, /publication_status", "published"/);
  });

  it("resolves discover slugs only through server functions", () => {
    const functionsSource = readSrc(
      "features/catalogue/public-catalogue.functions.ts",
    );
    assert.match(functionsSource, /resolveThisWeekMangaSlug/);
    assert.match(functionsSource, /resolveRandomMangaSlug/);
    assert.match(thisWeek, /resolveThisWeekMangaSlug/);
    assert.match(random, /resolveRandomMangaSlug/);
  });
});

describe("browse route", () => {
  const browse = readSrc("routes/browse.tsx");

  it("renders browse with pagination and published catalogue query", () => {
    assert.match(browse, /Browse all/);
    assert.match(browse, /listPublishedManga/);
    assert.match(browse, /MangaCard/);
    assert.match(browse, /validateSearch/);
    assert.match(browse, /Could not load the catalogue/);
    assert.match(browse, /No published titles yet/);
  });

  it("validates page search input", () => {
    assert.match(browse, /browseSearchSchema/);
    assert.match(browse, /\.catch\(1\)/);
  });
});
