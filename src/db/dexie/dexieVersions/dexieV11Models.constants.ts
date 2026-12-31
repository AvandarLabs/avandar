import type { AvaDexieVersionManager } from "@/db/dexie/dexieVersions/dexieVersions";

type V11Models = Parameters<
  typeof AvaDexieVersionManager.defineVersion<11>
>[0]["models"];

/** The tables of version 11, which version 12 changes in one place. */
export const V11_MODELS: V11Models = {
  LocalDataset: {
    primaryKey: "datasetId",
    columnsToIndex: ["userId", "workspaceId"],
  },
  LocalPublicDataset: {
    primaryKey: ["dashboardId", "datasetId"],
    columnsToIndex: ["dashboardId"],
  },
  ConsentAuditEntry: {
    primaryKey: "id",
    columnsToIndex: [
      "workspaceId",
      "userId",
      "timestamp",
      "context",
      "decision",
    ],
  },
  ClarificationAuditEntry: {
    primaryKey: "id",
    columnsToIndex: ["workspaceId", "timestamp", "outcome", "turnNumber"],
  },
  RelationCacheEntry: {
    primaryKey: "identityKey",
    // `columnsToIndex` cannot express Dexie's `[a+b]` compound-index
    // syntax (it is typed `Array<keyof DBRead>`), so the lookup filters
    // the handful of `tableName` candidates in JS instead of indexing a
    // compound (principalKey, tableName) key.
    columnsToIndex: ["tableName", "principalKey", "lastQueriedAt"],
  },
  RelationCachePayload: {
    primaryKey: "identityKey",
  },
};
