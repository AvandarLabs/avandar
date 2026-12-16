/* oxlint-disable typescript/no-namespace */
import type {
  DataCatalogDriveId,
  DataCatalogDriveModel,
} from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDrive.types.ts";

export { DataCatalogDriveParsers } from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDriveParsers.ts";

/** Data catalog drive available to data catalog drive callers. */
export namespace DataCatalogDrive {
  /** Public type for t. */
  export type T<K extends keyof DataCatalogDriveModel = "Read"> =
    DataCatalogDriveModel[K];
  /** Public type for ID. */
  export type Id = DataCatalogDriveId;
}
