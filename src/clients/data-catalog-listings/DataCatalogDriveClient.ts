import { DataCatalogDriveParsers } from "$/models/data-catalog-listings/DataCatalogDrive/DataCatalogDriveParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/** Validates data catalog drive client data at the model boundary. */
export const DataCatalogDriveClient = createUsableServiceClient(
  createRdbCrudClient({
    syncScope: "account",
    modelName: "DataCatalogDrive",
    tableName: "data_catalog_drives",
    dbTablePrimaryKey: "id",
    parsers: DataCatalogDriveParsers,
  }),
);
