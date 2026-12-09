/* oxlint-disable typescript/no-namespace */
import type {
  DataCatalogRelationColumnId,
  DataCatalogRelationColumnModel,
} from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumn.types.ts";

export { DataCatalogRelationColumnParsers } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumnParsers.ts";

/**
 * Data catalog relation column available to data catalog relation column
 * callers.
 */
export namespace DataCatalogRelationColumn {
  /** Public type for t. */
  export type T<K extends keyof DataCatalogRelationColumnModel = "Read"> =
    DataCatalogRelationColumnModel[K];
  /** Public type for ID. */
  export type Id = DataCatalogRelationColumnId;
}
