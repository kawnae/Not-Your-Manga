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
    "features/catalogue/catalogue.repository.server.ts",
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

  it("uses current provider discovery without chapter assumptions", () => {
    assert.match(repository, /provider\.discover\(kind, input\)/);
    assert.doesNotMatch(repository, /latestChapter|published_chapter/);
  });

  it("keeps provider reads available when local tracker overlays are unavailable", () => {
    assert.match(repository, /catalogue_overlay_unavailable/);
    assert.match(
      repository,
      /return fromProvider\(remote, local \?\? undefined\)/,
    );
    assert.match(repository, /Tracking mutations still fail closed/);
  });

  it("selects random manga through the provider boundary", () => {
    assert.match(repository, /provider\.random\(\)/);
    assert.doesNotMatch(repository, /publication_status/);
  });

  it("resolves discover slugs only through server functions", () => {
    const functionsSource = readSrc(
      "features/catalogue/catalogue.functions.ts",
    );
    assert.match(functionsSource, /getCurrentManga/);
    assert.match(functionsSource, /getRandomManga/);
    assert.match(thisWeek, /getCurrentManga/);
    assert.match(random, /getRandomManga/);
  });
});

describe("browse route", () => {
  const browse = readSrc("routes/browse.tsx");

  it("renders browse with pagination through the provider BFF", () => {
    assert.match(browse, /Browse all/);
    assert.match(browse, /browseManga/);
    assert.match(browse, /MangaCard/);
    assert.match(browse, /validateSearch/);
    assert.match(browse, /Could not load the catalogue/);
    assert.match(browse, /No titles found/);
  });

  it("validates page search input", () => {
    assert.match(browse, /browseSearchSchema/);
    assert.match(browse, /\.catch\(1\)/);
  });
});
