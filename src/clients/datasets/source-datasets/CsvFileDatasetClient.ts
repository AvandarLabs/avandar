import { CsvFileDatasetParsers } from "$/models/datasets/CsvFileDataset/CsvFileDatasetParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/** Validates CSV file dataset client data at the model boundary. */
export const CsvFileDatasetClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "CsvFileDataset",
    tableName: "datasets__csv_file",
    dbTablePrimaryKey: "id",
    parsers: CsvFileDatasetParsers,
  }),
);
