/** Derived datasets show rows built from the current SQL of every level. */
import "fake-indexeddb/auto";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { forgetVirtualDatasetRecords } from "@/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import {
  cacheSqlThenInvalidate,
  withWarmNative,
} from "./dashboardVirtualChartCache.helpers";
import {
  resetVirtualChartCacheMocks,
  virtualChartCacheMocks as mocks,
} from "./dashboardVirtualChartCache.mocks";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { WarmNativeRun } from "./dashboardVirtualChartCache.helpers";

const primary = createMapPublicationFixture({ name: "Collection A" });
const secondary = createMapPublicationFixture({ name: "Collection B" });
const intermediate = createMapPublicationFixture({ name: "Collection V1" });
const root = createMapPublicationFixture({ name: "Collection V2" });
const rootDataset = { ...root.dataset, sourceType: "virtual" as const };
const intermediateDataset = {
  ...intermediate.dataset,
  sourceType: "virtual" as const,
};
const concept = createConceptPublicationFixture(primary);
const conceptId = concept.conceptAttributes[0]!.conceptId;
const conceptSql = `SELECT lat, lon, notes FROM "concept_${conceptId}"`;
const rootSql = `SELECT lat, lon, notes FROM "${intermediate.dataset.id}"`;
const currentSql = `SELECT lat, lon, 'Current SQL' AS notes FROM "${primary.dataset.id}"`;
const principal = `w:${root.dataset.workspaceId}:${root.dataset.ownerId}`;
const allDatasets = [
  primary.dataset,
  secondary.dataset,
  intermediateDataset,
  rootDataset,
];
const allColumns = [primary, secondary, intermediate, root].flatMap(
  (fixture) => {
    return fixture.datasetColumns;
  },
);
const sqlById = new Map<Dataset.Id, string>();

function _claim(current: Dashboard.T): Dashboard.T {
  return {
    ...current,
    snapshotTransitionKind: "publish",
    snapshotTransitionRevision: "88888888-8888-4888-8888-888888888888",
    snapshotTransitionPriorVisibility: "draft",
  };
}

beforeEach(async () => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  await AvaDexie.DB.RelationCacheEntry.clear();
  await AvaDexie.DB.RelationCachePayload.clear();
  sqlById.clear();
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
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

async function _withWarmNative({
  tier,
  run,
}: Readonly<{
  tier: "queryable" | "storage";
  run: (native: Readonly<WarmNativeRun>) => Promise<void>;
}>): Promise<void> {
  await withWarmNative({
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

async function _cacheSqlThenInvalidate({
  id,
  nextSql,
}: Readonly<{ id: Dataset.Id; nextSql: string }>): Promise<void> {
  await cacheSqlThenInvalidate({ id, nextSql, sqlById });
}

async function _readNotes(
  options: Readonly<{ rebuildVirtualDatasets?: boolean }> = {},
): Promise<unknown[]> {
  const result = await WorkspaceQuerySession.runQuery({
    ...options,
    rawSql: `SELECT notes FROM "${root.dataset.id}"`,
    workspaceId: root.dataset.workspaceId,
  });
  return result.data.map((row) => {
    return row.notes;
  });
}

describe.each(["queryable", "storage"] as const)(
  "a query that rebuilds derived datasets, with a warm %s tier",
  (tier) => {
    it.each(["root", "nested"] as const)(
      "reads rows built from the current %s SQL and keeps them",
      async (level) => {
        const id = level === "root" ? root.dataset.id : intermediate.dataset.id;
        await _withWarmNative({
          tier,
          run: async () => {
            await _cacheSqlThenInvalidate({ id, nextSql: currentSql });
            expect(await _readNotes()).toEqual(["B note"]);
            await forgetVirtualDatasetRecords(AvaQueryClient);
            expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual([
              "Current SQL",
            ]);
            expect(await _readNotes()).toEqual(["Current SQL"]);
          },
        });
      },
    );
  },
);

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});
