import { VirtualDatasetParsers } from "$/models/datasets/VirtualDataset/VirtualDatasetParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/** Validates virtual dataset client data at the model boundary. */
export const VirtualDatasetClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "VirtualDataset",
    tableName: "datasets__virtual",
    dbTablePrimaryKey: "id",
    parsers: VirtualDatasetParsers,
  }),
);
