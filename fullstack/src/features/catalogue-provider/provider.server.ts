import { catalogueQuerySchema } from "./provider.schemas.ts";
import { createCatalogueProvider } from "./provider.factory.server.ts";
import type {
  CataloguePage,
  CatalogueQuery,
  DiscoveryKind,
  NormalizedManga,
} from "./provider.types.ts";

export async function searchCatalogue(
  input: CatalogueQuery,
): Promise<CataloguePage> {
  const query = catalogueQuerySchema.parse(input);
  return createCatalogueProvider().search(query);
}

export async function browseCatalogue(
  input: CatalogueQuery,
): Promise<CataloguePage> {
  const query = catalogueQuerySchema.parse(input);
  return createCatalogueProvider().browse(query);
}

export async function discoverCatalogue(
  kind: DiscoveryKind,
  input: CatalogueQuery,
): Promise<CataloguePage> {
  const query = catalogueQuerySchema.parse(input);
  return createCatalogueProvider().discover(kind, query);
}

export async function getCatalogueManga(
  externalId: string,
): Promise<NormalizedManga | null> {
  return createCatalogueProvider().getByExternalId(externalId);
}

export async function getRandomCatalogueManga(): Promise<NormalizedManga | null> {
  return createCatalogueProvider().random();
}
