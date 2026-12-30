import type { Dexie } from "dexie";

/** Seeds a populated v6 database including retired planning tables. */
export async function seedV6Database(legacyDatabase: Dexie): Promise<void> {
  legacyDatabase.version(6).stores({
    meta: "&key",
    LocalDataset: "&datasetId,userId,workspaceId",
    LocalPublicDataset: "&datasetId,dashboardId",
    ConsentAuditEntry: "&id,workspaceId,userId,timestamp,context,decision",
    ClarificationAuditEntry: "&id,workspaceId,timestamp,outcome,turnNumber",
    PlanAnnotation: "&id,planId,createdAt",
    PlanStepBlob: "&id,planId,stepId,savedAt",
  });
  await legacyDatabase.open();
  await legacyDatabase
    .table("ConsentAuditEntry")
    .put({ id: "preserved-entry" });
  await legacyDatabase.table("LocalPublicDataset").put({
    dashboardId: "old-dashboard",
    datasetId: "old-dataset",
  });
  await legacyDatabase
    .table("PlanAnnotation")
    .put({ id: "deleted-annotation" });
  await legacyDatabase.table("PlanStepBlob").put({ id: "deleted-step" });
}

/** Seeds a populated v7 database. */
export async function seedV7Database(legacyDatabase: Dexie): Promise<void> {
  legacyDatabase.version(7).stores({
    meta: "&key",
    LocalDatasetEntry: "&datasetId",
    LocalDataset: "&datasetId,userId,workspaceId",
    LocalPublicDataset: "&datasetId,dashboardId",
    ConsentAuditEntry: "&id,workspaceId,userId,timestamp,context,decision",
    ClarificationAuditEntry: "&id,workspaceId,timestamp,outcome,turnNumber",
  });
  await legacyDatabase.open();
  await legacyDatabase
    .table("ConsentAuditEntry")
    .put({ id: "preserved-entry" });
  await legacyDatabase.table("LocalPublicDataset").put({
    dashboardId: "old-dashboard",
    datasetId: "old-dataset",
  });
}

/**
 * A populated v9 database, including a `LocalDataset` row carrying
 * `parquetData`. `startDatasetUpload` stages resumable-upload bytes in that
 * same column, so v10 must leave it untouched rather than treat it as a
 * cache to clear.
 */
export async function seedV9DatabaseWithParquetData(
  legacyDatabase: Dexie,
): Promise<void> {
  legacyDatabase.version(9).stores({
    meta: "&key",
    LocalDataset: "&datasetId,userId,workspaceId",
    LocalPublicDataset: "&[dashboardId+datasetId],dashboardId",
    ConsentAuditEntry: "&id,workspaceId,userId,timestamp,context,decision",
    ClarificationAuditEntry: "&id,workspaceId,timestamp,outcome,turnNumber",
  });
  await legacyDatabase.open();
  await legacyDatabase.table("LocalDataset").put({
    datasetId: "staged-dataset",
    parquetData: new Blob(["parquet-bytes"]),
  });
}

/**
 * A database as v10 and v11 lay it out, with one row in every table: among
 * them relation-cache rows and a resumable-upload staging row.
 */
async function _seedRowInEveryTable(params: {
  legacyDatabase: Dexie;
  version: 10 | 11;
}): Promise<void> {
  const { legacyDatabase, version } = params;
  legacyDatabase.version(version).stores({
    meta: "&key",
    LocalDatasetEntry: "&datasetId",
    LocalDataset: "&datasetId,userId,workspaceId",
    LocalPublicDataset: "&[dashboardId+datasetId],dashboardId",
    ConsentAuditEntry: "&id,workspaceId,userId,timestamp,context,decision",
    ClarificationAuditEntry: "&id,workspaceId,timestamp,outcome,turnNumber",
    RelationCacheEntry: "&identityKey,tableName,principalKey,lastQueriedAt",
    RelationCachePayload: "&identityKey",
  });
  await legacyDatabase.open();
  await legacyDatabase.table("RelationCacheEntry").put({
    identityKey: "w:ws:u|sheet|v0|d0",
    tableName: "sheet",
    principalKey: "w:ws:u",
    lastQueriedAt: 1,
    staleAt: undefined,
  });
  await legacyDatabase.table("RelationCachePayload").put({
    identityKey: "w:ws:u|sheet|v0|d0",
    payload: new Blob(["parquet-bytes"]),
  });
  await legacyDatabase.table("meta").put({ key: "kept-meta" });
  await legacyDatabase
    .table("LocalDatasetEntry")
    .put({ datasetId: "kept-entry" });
  await legacyDatabase.table("LocalDataset").put({
    datasetId: "staged-dataset",
    parquetData: new Blob(["parquet-bytes"]),
  });
  await legacyDatabase.table("LocalPublicDataset").put({
    dashboardId: "kept-dashboard",
    datasetId: "kept-dataset",
  });
  await legacyDatabase.table("ConsentAuditEntry").put({ id: "kept-consent" });
  await legacyDatabase
    .table("ClarificationAuditEntry")
    .put({ id: "kept-clarification" });
}

/**
 * A v10 database, whose relation-cache rows were written before cached rows
 * carried a stale-at time.
 */
export async function seedV10DatabaseWithRelationCache(
  legacyDatabase: Dexie,
): Promise<void> {
  await _seedRowInEveryTable({ legacyDatabase, version: 10 });
}

/** A v11 database, which is what browsers hold before this upgrade. */
export async function seedV11Database(legacyDatabase: Dexie): Promise<void> {
  await _seedRowInEveryTable({ legacyDatabase, version: 11 });
}
