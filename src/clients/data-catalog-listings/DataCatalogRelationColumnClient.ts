import { DataCatalogRelationColumnParsers } from "$/models/data-catalog-listings/DataCatalogRelationColumn/DataCatalogRelationColumnParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/** Validates data catalog relation column client data at the model boundary. */
export const DataCatalogRelationColumnClient = createUsableServiceClient(
  createRdbCrudClient({
    syncScope: "account",
    modelName: "DataCatalogRelationColumn",
    tableName: "data_catalog_listings__relation_columns",
    dbTablePrimaryKey: "id",
    parsers: DataCatalogRelationColumnParsers,
  }),
);
