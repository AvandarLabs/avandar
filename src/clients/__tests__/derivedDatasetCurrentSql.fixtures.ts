/** Fixtures for derived dataset SQL and row-cache execution tests. */
import { vi } from "vitest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import * as ColumnReplacementReads from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import { cacheSqlThenInvalidate as cacheSql, withWarmNative as warmNative } from "./dashboardVirtualChartCache.helpers";
import { resetVirtualChartCacheMocks, virtualChartCacheMocks as mocks } from "./dashboardVirtualChartCache.mocks";
import { createConceptPublicationFixture, createMapPublicationFixture } from "./mapPublication.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { WarmNativeRun } from "./dashboardVirtualChartCache.helpers";
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { ColumnReplacement } from "@/clients/qetl/QueryMediator/QueryMediator.types";

export const primary = createMapPublicationFixture({ name: "Collection A" });
export const secondary = createMapPublicationFixture({ name: "Collection B" });
export const intermediate = createMapPublicationFixture({ name: "Collection V1" });
export const other = createMapPublicationFixture({ name: "Collection Other" });
export const root = createMapPublicationFixture({ name: "Collection V2" });
export const rootDataset = { ...root.dataset, sourceType: "virtual" as const };
export const intermediateDataset = {
  ...intermediate.dataset,
  sourceType: "virtual" as const,
};
export const concept = createConceptPublicationFixture(primary);
export const conceptId = concept.conceptAttributes[0]!.conceptId;
export const conceptSql = `SELECT lat, lon, notes FROM "concept_${conceptId}"`;
export const rootSql = `SELECT lat, lon, notes FROM "${intermediate.dataset.id}"`;
export const currentSql = `SELECT lat, lon, 'Current SQL' AS notes FROM "${primary.dataset.id}"`;
export const principal = `w:${root.dataset.workspaceId}:${root.dataset.ownerId}`;
export const allDatasets = [
  primary.dataset,
  secondary.dataset,
  intermediateDataset,
  rootDataset,
  { ...other.dataset, sourceType: "virtual" as const },
];
export const allColumns = [primary, secondary, intermediate, root, other].flatMap(
  (fixture) => {
    return fixture.datasetColumns;
  },
);
export const sqlById = new Map<Dataset.Id, string>();

const ROOT_COLUMN_REPLACEMENTS: ColumnReplacement[] = [
  { originalName: "lat", alias: "latitude" },
  { originalName: "LON", alias: "longitude", dataType: "BIGINT" },
  {
    originalName: "notes",
    valueMapping: {
      datasetColumnId: root.datasetColumns[2]!.id,
      direction: "decode",
      pairs: [
        {
          code: "A note",
          label: "Mapped note",
          acceptedSpellings: [],
          isMissing: false,
        },
      ],
      isOrdered: false,
      overrides: [],
      keepsOriginalAs: "notes_original",
      outputDataType: "varchar",
      inputDataType: undefined,
    },
  },
];

function _claim(current: Dashboard.T): Dashboard.T {
  return {
    ...current,
    snapshotTransitionKind: "publish",
    snapshotTransitionRevision: "88888888-8888-4888-8888-888888888888",
    snapshotTransitionPriorVisibility: "draft",
  };
}

/** Resets the dataset SQL, query cache, and persisted relation rows. */
export async function resetCurrentSqlFixture(): Promise<void> {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  await AvaDexie.DB.RelationCacheEntry.clear();
  await AvaDexie.DB.RelationCachePayload.clear();
  allDatasets.splice(5);
  allColumns.splice(15);
  sqlById.clear();
  sqlById.set(other.dataset.id, `SELECT * FROM "${primary.dataset.id}"`);
  sqlById.set(root.dataset.id, rootSql);
  sqlById.set(intermediate.dataset.id, conceptSql);
  resetVirtualChartCacheMocks({
    allDatasets,
    allColumns,
    sqlById,
    concept,
    conceptId,
    root,
    rootDataset,
    claim: _claim,
  });
}

/** Runs row-cache scenarios with native DuckDB and persisted virtual bytes. */
export async function withWarmNative({
  tier,
  run,
}: Readonly<{
  tier: "queryable" | "storage";
  run: (native: Readonly<WarmNativeRun>) => Promise<void>;
}>): Promise<void> {
  await warmNative({
    tier,
    primaryDatasetId: primary.dataset.id,
    secondaryDatasetId: secondary.dataset.id,
    intermediateDatasetId: intermediate.dataset.id,
    principal,
    sqlById,
    mocks,
    run,
  });
}

/** Caches one SQL definition and marks its query entry invalidated. */
export async function cacheSqlThenInvalidate({
  id,
  nextSql,
}: Readonly<{ id: Dataset.Id; nextSql: string }>): Promise<void> {
  await cacheSql({ id, nextSql, sqlById });
}

/** Reads note values through the workspace query session. */
export async function readNotes(
  options: Readonly<{
    datasetId?: Dataset.Id;
    rebuildVirtualDatasets?: boolean;
    assertQueryRelations?: QueryRelationAssertion;
  }> = {},
): Promise<unknown[]> {
  const { datasetId = root.dataset.id, ...query } = options;
  const result = await WorkspaceQuerySession.runQuery({
    ...query,
    rawSql: `SELECT notes FROM "${datasetId}"`,
    workspaceId: root.dataset.workspaceId,
  });
  return result.data.map((row) => {
    return row.notes;
  });
}

/** Reads all columns through the workspace query session. */
export async function readAllRows(datasetId: Dataset.Id): Promise<unknown[]> {
  const result = await WorkspaceQuerySession.runQuery({
    rawSql: `SELECT * FROM "${datasetId}"`,
    workspaceId: root.dataset.workspaceId,
  });
  return result.data;
}

/** Caps catalog reads while a test follows circular virtual dataset SQL. */
export function limitDatasetReads(): () => void {
  const getAll = mocks.datasets.getMockImplementation()!;
  let reads = 0;
  mocks.datasets.mockImplementation(async (...args) => {
    reads += 1;
    if (reads > 20) {
      throw new Error("Dataset catalog read limit reached");
    }
    return await getAll(...args);
  });
  return () => {
    mocks.datasets.mockImplementation(getAll);
  };
}

/** Supplies root dataset renames, casts, and dictionary mappings. */
export function setRootColumnReplacements(): void {
  const read = ColumnReplacementReads.loadColumnReplacements;
  vi.spyOn(ColumnReplacementReads, "loadColumnReplacements").mockImplementation(
    async (datasetIds) => {
      const loaded = await read(datasetIds);
      return {
        replacementsByDatasetId: {
          ...loaded.replacementsByDatasetId,
          [root.dataset.id]: ROOT_COLUMN_REPLACEMENTS,
        },
        projectionKeyByDatasetId: {
          ...loaded.projectionKeyByDatasetId,
          [root.dataset.id]: getProjectionKey(ROOT_COLUMN_REPLACEMENTS),
        },
      };
    },
  );
}

