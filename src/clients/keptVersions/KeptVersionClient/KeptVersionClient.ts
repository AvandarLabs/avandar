import { KeptVersionParsers } from "$/models/KeptVersion/KeptVersion";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";

/**
 * Reads the values that later saves and deletes replaced. The server keeps
 * them and returns only those that the person wrote or replaced, and may still
 * read.
 *
 * An `update` of `reviewedAt` says that the person looked at a version, which
 * starts the time until the server removes it. The server refuses to insert or
 * delete one. Versions of records that belong to no workspace are not copied
 * to the computer.
 */
export const KeptVersionClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "KeptVersion",
    tableName: "sync_replaced_versions",
    dbTablePrimaryKey: "id",
    syncScope: "workspace",
    parsers: KeptVersionParsers,
  }),
);
