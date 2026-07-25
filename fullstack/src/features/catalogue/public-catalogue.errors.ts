/**
 * Public catalogue reuses the shared, safe catalogue domain errors.
 * Never include SQLSTATE, table names, or stack traces in messages.
 */
export {
  CatalogueError,
  catalogueFail,
  catalogueForbidden,
  catalogueNotFound,
  catalogueOk,
  catalogueUnauthorized,
  catalogueUnexpected,
  catalogueValidation,
  isCatalogueError,
  toCatalogueResult,
  type CatalogueErrorCode,
  type CatalogueResult,
} from "../admin/catalogue/catalogue.errors.ts";
