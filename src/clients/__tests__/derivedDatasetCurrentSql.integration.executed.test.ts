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
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import * as ColumnReplacementReads from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import { clearVirtualDatasetCaches } from "@/lib/datasets/clearVirtualDatasetCaches/clearVirtualDatasetCaches";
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
import type { QueryRelationAssertion } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { ColumnReplacement } from "@/clients/qetl/QueryMediator/QueryMediator.types";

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

async function _readAllRows(datasetId: Dataset.Id): Promise<unknown[]> {
  const result = await WorkspaceQuerySession.runQuery({
    rawSql: `SELECT * FROM "${datasetId}"`,
    workspaceId: root.dataset.workspaceId,
  });
  return result.data;
}

/** Caps catalog reads while a test follows circular virtual dataset SQL. */
function _limitDatasetReads(): () => void {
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

function _setRootColumnReplacements(): void {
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

    it.each(["self", "nested"] as const)(
      "rejects a %s circular dependency and releases its lease",
      async (level) => {
        await _withWarmNative({
          tier,
          run: async () => {
            expect(await _readNotes()).toEqual(["B note"]);
            const id =
              level === "self" ? root.dataset.id : intermediate.dataset.id;
            await _cacheSqlThenInvalidate({
              id,
              nextSql: `SELECT lat, lon, notes FROM "${root.dataset.id}"`,
            });
            await forgetVirtualDatasetRecords(AvaQueryClient);
            const restoreDatasetReads = _limitDatasetReads();
            try {
              await expect(
                _readNotes({ rebuildVirtualDatasets: true }),
              ).rejects.toThrow("circular dependency");
            } finally {
              restoreDatasetReads();
            }
            expect(await _readNotes()).toEqual(["B note"]);
            sqlById.set(root.dataset.id, rootSql);
            sqlById.set(intermediate.dataset.id, conceptSql);
            await forgetVirtualDatasetRecords(AvaQueryClient);
            expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual([
              "A note",
            ]);
          },
        });
      },
    );

    it.each(["explicit", "asserted"] as const)(
      "keeps every rebuilt column for ordinary reads after an %s query",
      async (mode) => {
        await _withWarmNative({
          tier,
          run: async () => {
            const datasetId = intermediate.dataset.id;
            expect(await _readAllRows(datasetId)).toEqual([
              { lat: 40, lon: -73, notes: "B note" },
            ]);
            expect(
              await _readNotes({
                datasetId,
                rebuildVirtualDatasets: mode === "explicit",
                ...(mode === "asserted"
                  ? { assertQueryRelations: () => {} }
                  : {}),
              }),
            ).toEqual(["A note"]);
            expect(await _readAllRows(datasetId)).toEqual([
              { lat: 40, lon: -73, notes: "A note" },
            ]);
            await mocks.dropTableViewAndFile({ tableOrViewName: datasetId });
            QueryableRelationColumns.forget(datasetId);
            expect(await _readAllRows(datasetId)).toEqual([
              { lat: 40, lon: -73, notes: "A note" },
            ]);
          },
        });
      },
    );

    it("rebuilds a shared virtual source in separate branches", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          const result = await WorkspaceQuerySession.runQuery({
            rawSql: `SELECT a.notes FROM "${root.dataset.id}" a JOIN "${intermediate.dataset.id}" b ON a.lat = b.lat`,
            workspaceId: root.dataset.workspaceId,
            rebuildVirtualDatasets: true,
          });
          expect(result.data).toEqual([{ notes: "A note" }]);
        },
      });
    });

    it("applies replacements to the columns in the current SQL", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          expect(await _readNotes()).toEqual(["B note"]);
          _setRootColumnReplacements();
          await _cacheSqlThenInvalidate({
            id: root.dataset.id,
            nextSql: `SELECT '7' AS lon, notes, 'kept' AS extra FROM "${primary.dataset.id}"`,
          });
          await forgetVirtualDatasetRecords(AvaQueryClient);
          expect(await _readNotes({ rebuildVirtualDatasets: true })).toEqual([
            "Mapped note",
          ]);
          const rows = [
            {
              longitude: 7,
              notes: "Mapped note",
              notes_original: "A note",
              extra: "kept",
            },
          ];
          expect(await _readAllRows(root.dataset.id)).toEqual(rows);
          await mocks.dropTableViewAndFile({
            tableOrViewName: root.dataset.id,
          });
          QueryableRelationColumns.forget(root.dataset.id);
          expect(await _readAllRows(root.dataset.id)).toEqual(rows);
        },
      });
    });
  },
);

describe.each(["queryable", "storage"] as const)(
  "queries after a derived dataset is saved, with a warm %s tier",
  (tier) => {
    it("shows rows built from the saved SQL in the datasets above it", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          await _cacheSqlThenInvalidate({
            id: intermediate.dataset.id,
            nextSql: currentSql,
          });
          expect(await _readNotes()).toEqual(["B note"]);
          await clearVirtualDatasetCaches({
            queryClient: AvaQueryClient,
            datasetId: intermediate.dataset.id,
            userId: root.dataset.ownerId,
            workspaceId: root.dataset.workspaceId,
          });
          expect(await _readNotes()).toEqual(["Current SQL"]);
        },
      });
    });
  },
);

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});
