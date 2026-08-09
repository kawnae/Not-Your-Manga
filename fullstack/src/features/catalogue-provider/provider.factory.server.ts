import type { CatalogueProvider } from "./provider.types.ts";
import { FixtureCatalogueProvider } from "./fixture.server.ts";
import { UnconfiguredCatalogueProvider } from "./unconfigured.server.ts";
import { MyAnimeListCatalogueProvider } from "./myanimelist.server.ts";

let providerOverride: CatalogueProvider | null = null;

export function setCatalogueProviderForTests(
  provider: CatalogueProvider | null,
): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Catalogue provider overrides are test-only.");
  }
  providerOverride = provider;
}

export function createCatalogueProvider(): CatalogueProvider {
  if (providerOverride) return providerOverride;

  const configured = process.env.CATALOGUE_PROVIDER?.trim().toLowerCase();
  if (configured === "fixture" && process.env.NODE_ENV === "test") {
    return new FixtureCatalogueProvider();
  }

  if (configured === "myanimelist") {
    return new MyAnimeListCatalogueProvider(process.env.MAL_CLIENT_ID ?? "");
  }

  return new UnconfiguredCatalogueProvider();
}
