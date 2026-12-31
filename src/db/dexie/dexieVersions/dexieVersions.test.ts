// @vitest-environment happy-dom
import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prop } from "@avandar/utils";
import { Dexie } from "dexie";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createDexieLocalStore } from "@/clients/localRecords/createDexieLocalStore";
import {
  AvaDexieVersionManager,
  CURRENT_AVA_DEXIE_VERSION,
} from "./dexieVersions";

const db = AvaDexieVersionManager.getVersion(CURRENT_AVA_DEXIE_VERSION);

const v5Schemas = {
  LocalDatasetEntry: {
    primaryKey: "datasetId",
    indexes: [],
  },
  LocalDataset: {
    primaryKey: "datasetId",
    indexes: ["userId", "workspaceId"],
  },
  LocalPublicDataset: {
    primaryKey: "datasetId",
    indexes: ["dashboardId"],
  },
  ConsentAuditEntry: {
    primaryKey: "id",
    indexes: ["workspaceId", "userId", "timestamp", "context", "decision"],
  },
  ClarificationAuditEntry: {
    primaryKey: "id",
    indexes: ["workspaceId", "timestamp", "outcome", "turnNumber"],
  },
} as const;

const v7Schemas = v5Schemas;

// v8 drops `LocalPublicDataset` entirely and v9 recreates it with a compound
// primary key, because IndexedDB cannot re-key a store in place.
const v9Schemas = {
  ...v7Schemas,
  LocalPublicDataset: {
    primaryKey: "[dashboardId+datasetId]",
    indexes: ["dashboardId"],
  },
} as const;

// v10 adds the relation cache's two tables and deletes nothing.
const v10Schemas = {
  ...v9Schemas,
  RelationCacheEntry: {
    primaryKey: "identityKey",
    indexes: ["tableName", "principalKey", "lastQueriedAt"],
  },
  RelationCachePayload: {
    primaryKey: "identityKey",
    indexes: [],
  },
} as const;

// v12 lets a clarification entry be listed by the person it belongs to.
const v12Schemas = {
  ...v10Schemas,
  ClarificationAuditEntry: {
    primaryKey: "id",
    indexes: ["workspaceId", "userId", "timestamp", "outcome", "turnNumber"],
  },
} as const;

/** The store names IndexedDB physically holds, as opposed to Dexie's schema. */
function _readStoredTableNames(): readonly string[] {
  return Array.from(db.backendDB().objectStoreNames);
}

/**
 * The key path IndexedDB physically stored for a table.
 *
 * `table.schema.primKey.keyPath` only reports the schema Dexie *declared*, so
 * it shows the intended key even when the upgrade never reached the backing
 * store. Reading the object store from the same open connection is the only
 * way to prove the store was really rebuilt.
 */
function _readStoredKeyPath(
  tableName: string,
): string | readonly string[] | null {
  return db.backendDB().transaction(tableName).objectStore(tableName).keyPath;
}

/**
 * Replaces the database with one written by an older release, then reopens the
 * current version through the real Dexie upgrade path.
 */
async function _upgradeFromLegacyDatabase(
  seed: (legacyDatabase: Dexie) => Promise<void>,
): Promise<void> {
  db.close();
  await Dexie.delete("AvandarDB");

  const legacyDatabase = new Dexie("AvandarDB");
  await seed(legacyDatabase);
  legacyDatabase.close();

  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {
    // JSDOM does not implement the application reload triggered by upgrades.
  });
  try {
    await db.open();
  } finally {
    consoleError.mockRestore();
  }
}

async function _seedV6Database(legacyDatabase: Dexie): Promise<void> {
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

async function _seedV7Database(legacyDatabase: Dexie): Promise<void> {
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
async function _seedV9DatabaseWithParquetData(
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
 * A v10 database holding relation-cache rows written before cached rows
 * carried a stale-at time, plus one row in every other table (among them a
 * resumable-upload staging row), so the v11 upgrade can be shown to clear
 * the relation cache and keep everything else.
 */
async function _seedV10DatabaseWithRelationCache(
  legacyDatabase: Dexie,
): Promise<void> {
  legacyDatabase.version(10).stores({
    meta: "&key",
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
 * A v11 database with one consent entry that names its person, and one
 * clarification entry written before those entries named anybody.
 */
async function _seedV11Database(legacyDatabase: Dexie): Promise<void> {
  legacyDatabase.version(11).stores({
    meta: "&key",
    LocalDataset: "&datasetId,userId,workspaceId",
    LocalPublicDataset: "&[dashboardId+datasetId],dashboardId",
    ConsentAuditEntry: "&id,workspaceId,userId,timestamp,context,decision",
    ClarificationAuditEntry: "&id,workspaceId,timestamp,outcome,turnNumber",
    RelationCacheEntry: "&identityKey,tableName,principalKey,lastQueriedAt",
    RelationCachePayload: "&identityKey",
  });
  await legacyDatabase.open();
  await legacyDatabase.table("ConsentAuditEntry").put({
    id: "kept-consent",
    workspaceId: "workspace-1",
    userId: "user-1",
  });
  await legacyDatabase.table("ClarificationAuditEntry").put({
    id: "unowned-clarification",
    workspaceId: "workspace-1",
    timestamp: Date.now(),
  });
}

/**
 * A store that was rebuilt has to be usable, not merely present. Writing and
 * reading back by compound key is the positive control for the emptiness
 * assertions, which would also pass against a store that does not exist.
 */
async function _assertCompoundKeyRoundTrips(): Promise<void> {
  const table = db.table("LocalPublicDataset");
  await table.put({
    dashboardId: "new-dashboard",
    datasetId: "new-dataset",
    downloadedAt: "2026-01-01T00:00:00.000Z",
  });
  await expect(
    table.get(["new-dashboard", "new-dataset"]),
  ).resolves.toMatchObject({ dashboardId: "new-dashboard" });
  await table.clear();
}

afterAll(async () => {
  await db.delete();
});

describe("AvaDexie v12 schema", () => {
  it("keeps a clarification entry that names nobody, and lists it for nobody", async () => {
    await _upgradeFromLegacyDatabase(_seedV11Database);

    await expect(
      db.table("ClarificationAuditEntry").get("unowned-clarification"),
    ).resolves.toBeDefined();
    const store = createDexieLocalStore({
      db,
      owner: { project: "project-1", person: "user-1" },
    });
    await expect(
      store.list(store.owner, "ClarificationAuditEntry/"),
    ).resolves.toEqual([]);
    await expect(
      store.read(store.owner, "ClarificationAuditEntry/unowned-clarification"),
    ).resolves.toBeUndefined();
    await expect(
      store.list(store.owner, "ConsentAuditEntry/"),
    ).resolves.toHaveLength(1);
  });

  it("has a documented home for every table", () => {
    const document = readFileSync(
      join(process.cwd(), "docs/architecture/desktop-local-records.md"),
      "utf8",
    );
    const undocumentedTables = db.tables.map(prop("name")).filter((name) => {
      return !document.includes(`\`${name}\``);
    });

    expect(undocumentedTables).toEqual([]);
  });
});

describe("AvaDexie v11 schema", () => {
  it("clears relation-cache rows that predate stale-at times, so live sources are acquired again, and keeps everything else", async () => {
    await _upgradeFromLegacyDatabase(_seedV10DatabaseWithRelationCache);

    await expect(db.table("RelationCacheEntry").count()).resolves.toBe(0);
    await expect(db.table("RelationCachePayload").count()).resolves.toBe(0);
    await expect(
      db.table("LocalDataset").get("staged-dataset"),
    ).resolves.toBeDefined();
    await expect(
      db.table("LocalPublicDataset").get(["kept-dashboard", "kept-dataset"]),
    ).resolves.toBeDefined();
    await expect(
      db.table("ConsentAuditEntry").get("kept-consent"),
    ).resolves.toBeDefined();
    await expect(
      db.table("ClarificationAuditEntry").get("kept-clarification"),
    ).resolves.toBeDefined();
  });
});

describe("AvaDexie v10 schema", () => {
  it("keeps every earlier table in the current layout", async () => {
    await db.open();

    expect(
      db.tables
        .map(({ name }) => {
          return name;
        })
        .sort(),
    ).toEqual([...Object.keys(v12Schemas), "meta"].sort());

    Object.entries(v12Schemas).forEach(
      ([tableName, { primaryKey, indexes }]) => {
        const table = db.table(tableName);

        expect(table.schema.primKey.name).toBe(primaryKey);
        expect(
          table.schema.indexes.map(({ name }) => {
            return name;
          }),
        ).toEqual(indexes);
      },
    );
  });

  it("adds the relation cache tables without deleting anything", async () => {
    await _upgradeFromLegacyDatabase(_seedV9DatabaseWithParquetData);

    const storedTableNames = _readStoredTableNames();
    expect(storedTableNames).toContain("RelationCacheEntry");
    expect(storedTableNames).toContain("RelationCachePayload");

    await expect(db.table("RelationCacheEntry").count()).resolves.toBe(0);
    await expect(db.table("RelationCachePayload").count()).resolves.toBe(0);

    // The resumable-upload staging blob survives untouched: v10 must not
    // treat `LocalDataset.parquetData` as a cache it is free to clear. (Not
    // asserting `instanceof Blob`: fake-indexeddb's structured clone
    // downgrades a Blob to a plain object, which no browser does. The key
    // surviving, rather than being stripped by the migration, is what this
    // covers.)
    const stagedRow = await db.table("LocalDataset").get("staged-dataset");
    expect(stagedRow).toBeDefined();
    expect(Object.keys(stagedRow!)).toContain("parquetData");
    expect(stagedRow!.parquetData).toBeDefined();
  });

  it("keys the public snapshot cache by dashboard and dataset together", () => {
    // Two dashboards can publish the same dataset with different slices. Keyed
    // by datasetId alone they overwrite each other, so a private snapshot can
    // be served into a public dashboard's render.
    expect(db.LocalPublicDataset.schema.primKey.keyPath).toEqual([
      "dashboardId",
      "datasetId",
    ]);
    expect(_readStoredKeyPath("LocalPublicDataset")).toEqual([
      "dashboardId",
      "datasetId",
    ]);
  });

  it("rebuilds the public snapshot store when upgrading a populated v6 database", async () => {
    await _upgradeFromLegacyDatabase(_seedV6Database);

    // The store must be physically recreated. Dexie reports the declared
    // compound key either way, so only the backing store proves the rebuild.
    expect(_readStoredKeyPath("LocalPublicDataset")).toEqual([
      "dashboardId",
      "datasetId",
    ]);
    await expect(db.table("LocalPublicDataset").count()).resolves.toBe(0);
    await _assertCompoundKeyRoundTrips();

    // Unrelated data survives the rebuild.
    await expect(
      db.table("ConsentAuditEntry").get("preserved-entry"),
    ).resolves.toMatchObject({ id: "preserved-entry" });

    const storedTableNames = _readStoredTableNames();
    expect(storedTableNames).not.toContain("PlanAnnotation");
    expect(storedTableNames).not.toContain("PlanStepBlob");
  });

  it("rebuilds the public snapshot store when upgrading a populated v7 database", async () => {
    // A v7 database is the common case in the wild. Re-keying the store in
    // place made Dexie abort the whole upgrade with "Not yet support for
    // changing primary key", so the database never opened at all.
    await _upgradeFromLegacyDatabase(_seedV7Database);

    expect(_readStoredKeyPath("LocalPublicDataset")).toEqual([
      "dashboardId",
      "datasetId",
    ]);
    await expect(db.table("LocalPublicDataset").count()).resolves.toBe(0);
    await _assertCompoundKeyRoundTrips();

    await expect(
      db.table("ConsentAuditEntry").get("preserved-entry"),
    ).resolves.toMatchObject({ id: "preserved-entry" });
  });
});
