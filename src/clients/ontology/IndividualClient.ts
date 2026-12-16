import { IndividualParsers } from "$/models/ontology/Individual/IndividualParsers";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/** Validates individual client data at the model boundary. */
export const IndividualClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "Individual",
    tableName: "individuals",
    dbTablePrimaryKey: "id",
    parsers: IndividualParsers,
  }),
);
