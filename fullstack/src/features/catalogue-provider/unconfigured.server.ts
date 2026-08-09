import {
  CatalogueProviderError,
  type CatalogueProvider,
} from "./provider.types.ts";

function notConfigured(): never {
  throw new CatalogueProviderError(
    "PROVIDER_NOT_CONFIGURED",
    "Catalogue discovery is temporarily unavailable because no approved provider has been configured.",
  );
}

export class UnconfiguredCatalogueProvider implements CatalogueProvider {
  readonly source = "unconfigured";
  search = notConfigured;
  browse = notConfigured;
  getByExternalId = notConfigured;
  discover = notConfigured;
  random = notConfigured;
  related = notConfigured;
}
