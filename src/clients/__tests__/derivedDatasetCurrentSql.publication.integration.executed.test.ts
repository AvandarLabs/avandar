/** Derived datasets show rows built from the current SQL of every level. */
import "fake-indexeddb/auto";
import { createWebLogger } from "@avandar/logger";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import {
  cacheSqlThenInvalidate,
  readUploadedNotes,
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
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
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
let dashboard: Dashboard.T;
let settings: PublishSettings.T;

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
  dashboard = {
    ...root.dashboard,
    config: {
      content: [
        {
          type: "DataViz",
          props: {
            id: "notes",
            nlQuery: { rawSql: `SELECT notes FROM "${root.dataset.id}"` },
          },
        },
      ],
    },
  };
  settings = { version: 1, slices: {} };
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

async function _publish(
  visibility: "public" | "workspace" = "public",
): Promise<Dashboard.T> {
  return await publishDashboard({
    context: {
      clientLogger: createWebLogger({ enabled: false }),
      dbClient: AvaSupabase.db(),
      parsers: DashboardParsers,
      getDashboardById: async () => {
        return dashboard;
      },
      getPublishSettings: async () => {
        return { settings, updatedAt: undefined };
      },
      savePublishSettings: mocks.save,
      validateDashboardSlug: async () => {
        return { isValid: true };
      },
    },
    params: {
      dashboardId: dashboard.id,
      visibility,
      publishSettings: { settings, expectedUpdatedAt: undefined },
    },
  });
}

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

async function _uploadedNotes(
  native: Readonly<WarmNativeRun>,
): Promise<unknown[]> {
  return readUploadedNotes({
    ...native,
    datasetId: root.dataset.id,
    uploadDataset: mocks.uploadDataset,
  });
}

describe.each(["queryable", "storage"] as const)(
  "publication with the default data choices and a warm %s tier",
  (tier) => {
    describe.each(["public", "workspace"] as const)(
      "%s visibility",
      (visibility) => {
        it.each(["root", "nested"] as const)(
          "builds a chart's derived rows from the current %s SQL",
          async (level) => {
            const id =
              level === "root" ? root.dataset.id : intermediate.dataset.id;
            await _withWarmNative({
              tier,
              run: async (native) => {
                await _cacheSqlThenInvalidate({
                  id,
                  nextSql: currentSql,
                });
                await _publish(visibility);
                expect(await _uploadedNotes(native)).toEqual(["Current SQL"]);
              },
            });
            expect(mocks.notify).not.toHaveBeenCalled();
          },
        );

        it("builds nested concept rows from the current column mappings", async () => {
          await _withWarmNative({
            tier,
            run: async (native) => {
              await _publish(visibility);
              expect(await _uploadedNotes(native)).toEqual(["A note"]);
            },
          });
        });
      },
    );

    it("stops without a new revision when the current SQL cannot run", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          await _cacheSqlThenInvalidate({
            id: intermediate.dataset.id,
            nextSql: `SELECT lat, lon, missing AS notes FROM "${primary.dataset.id}"`,
          });
          await expect(_publish()).rejects.toThrow();
        },
      });
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
      expect(mocks.abort).toHaveBeenCalledOnce();
    });

    it.each(["root", "nested"] as const)(
      "builds a map's derived rows from the current %s SQL",
      async (level) => {
        dashboard = root.dashboard;
        const id = level === "root" ? root.dataset.id : intermediate.dataset.id;
        await _withWarmNative({
          tier,
          run: async () => {
            await _cacheSqlThenInvalidate({
              id,
              nextSql: currentSql,
            });
            await _publish();
          },
        });
        expect(
          mocks.uploadMap.mock.calls[0]![0].snapshot.layers[0]!
            .featureCollection.features[0]!.properties,
        ).toEqual({ notes: "Current SQL" });
      },
    );
  },
);

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});
