import assert from "node:assert/strict";
import { after, afterEach, before, describe, it } from "node:test";

import { FixtureCatalogueProvider } from "./fixture.server.ts";
import { setCatalogueProviderForTests } from "./provider.factory.server.ts";
import { normalizedMangaSchema } from "./provider.schemas.ts";
import { searchCatalogue } from "./provider.server.ts";
import { CatalogueProviderError } from "./provider.types.ts";
import { UnconfiguredCatalogueProvider } from "./unconfigured.server.ts";

const originalNodeEnv = process.env.NODE_ENV;
before(() => {
  process.env.NODE_ENV = "test";
});
afterEach(() => setCatalogueProviderForTests(null));
after(() => {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;
});

describe("catalogue provider boundary", () => {
  it("normalizes deterministic fixture data", async () => {
    setCatalogueProviderForTests(new FixtureCatalogueProvider());
    const page = await searchCatalogue({
      query: "rain",
      page: 1,
      pageSize: 12,
    });
    assert.equal(page.items.length, 1);
    assert.equal(normalizedMangaSchema.parse(page.items[0]).source, "fixture");
  });

  it("filters normalized fields without exposing raw payloads", async () => {
    const provider = new FixtureCatalogueProvider();
    const page = await provider.browse({
      mangaTypes: ["manhua"],
      genres: ["Sci-Fi"],
      page: 1,
      pageSize: 24,
    });
    assert.deepEqual(
      page.items.map((item) => item.externalId),
      ["jade-engine-3"],
    );
  });

  it("fails explicitly when production has no approved provider", () => {
    const provider = new UnconfiguredCatalogueProvider();
    assert.throws(
      () => provider.random(),
      (error: unknown) =>
        error instanceof CatalogueProviderError &&
        error.code === "PROVIDER_NOT_CONFIGURED",
    );
  });
});
