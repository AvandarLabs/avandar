import { PdfFileDatasetParsers } from "$/models/datasets/PdfFileDataset/PdfFileDatasetParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/** Validates PDF file dataset client data at the model boundary. */
export const PdfFileDatasetClient = createUsableServiceClient(
  createRdbCrudClient({
    dbTablePrimaryKey: "id",
    modelName: "PdfFileDataset",
    parsers: PdfFileDatasetParsers,
    tableName: "datasets__pdf_file",
  }),
);
