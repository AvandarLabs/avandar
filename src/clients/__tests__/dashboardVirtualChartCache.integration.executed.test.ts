/** Current virtual definitions and rows used by chart and map publication. */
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
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers/DashboardParsers";
import { PublishBlockedError } from "@/clients/dashboards/DashboardClient/PublishBlockedError";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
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
  settings = {
    version: 1,
    slices: {
      [secondary.dataset.id]: {
        mode: "custom",
        columns: ["lat", "lon"],
        rowFilters: [],
      },
      [root.dataset.id]: { mode: "queried" },
    },
  };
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

async function _uploadedNotes(
  native: Readonly<WarmNativeRun>,
): Promise<unknown[]> {
  return readUploadedNotes({
    ...native,
    datasetId: root.dataset.id,
    uploadDataset: mocks.uploadDataset,
  });
}

async function _cacheSqlThenInvalidate({
  id,
  nextSql,
}: Readonly<{ id: Dataset.Id; nextSql: string }>): Promise<void> {
  await cacheSqlThenInvalidate({ id, nextSql, sqlById });
}

describe.each(["queryable", "storage"] as const)(
  "virtual chart publication with a warm %s tier",
  (tier) => {
    describe.each(["public", "workspace"] as const)(
      "%s visibility",
      (visibility) => {
        it.each(["queried", "all_columns"] as const)(
          "publishes current concept rows for a derived %s choice",
          async (mode) => {
            settings.slices[root.dataset.id] = { mode };
            await _withWarmNative({
              tier,
              run: async (native) => {
                await _publish(visibility);
                expect(await _uploadedNotes(native)).toEqual(["A note"]);
              },
            });
          },
        );

        it("aborts a publish when its live nested concept contributor becomes limited", async () => {
          mocks.claim.mockImplementationOnce(
            async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
              mocks.resolvedMappings.mockResolvedValue(
                concept.datasetColumnMappings.map((mapping, index) => {
                  return {
                    ...mapping,
                    datasetId: secondary.dataset.id,
                    datasetColumnId: secondary.datasetColumns[index]!.id,
                  };
                }),
              );
              return _claim(current);
            },
          );
          await _withWarmNative({
            tier,
            run: async () => {
              await expect(_publish(visibility)).rejects.toMatchObject({
                name: "PublishBlockedError",
                blockers: [
                  {
                    kind: "derived_dataset_needs_choice",
                    datasetId: root.dataset.id,
                    limitedSources: [{ datasetId: secondary.dataset.id }],
                  },
                ],
              });
            },
          });
          expect(mocks.abort).toHaveBeenCalledOnce();
          expect(mocks.uploadDataset).not.toHaveBeenCalled();
          expect(mocks.commit).not.toHaveBeenCalled();
          expect(mocks.notify).not.toHaveBeenCalled();
        });

        it("publishes a literal projected beside permitted source columns through an outer star", async () => {
          sqlById.set(
            root.dataset.id,
            `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`,
          );
          dashboard = {
            ...dashboard,
            config: {
              content: [
                {
                  type: "DataViz",
                  props: {
                    id: "notes",
                    nlQuery: { rawSql: `SELECT * FROM "${root.dataset.id}"` },
                  },
                },
              ],
            },
          };
          await _withWarmNative({
            tier,
            run: async (native) => {
              await _publish(visibility);
              expect(await _uploadedNotes(native)).toEqual(["Label"]);
            },
          });
        });

        it.each([
          { level: "root", mode: "default" },
          { level: "root", mode: "all_columns" },
          { level: "nested", mode: "default" },
          { level: "nested", mode: "all_columns" },
        ] as const)(
          "publishes the current $level SQL for a derived $mode choice after invalidation",
          async ({ level, mode }) => {
            if (mode === "default") {
              delete settings.slices[root.dataset.id];
            } else {
              settings.slices[root.dataset.id] = { mode };
            }
            const id =
              level === "root" ? root.dataset.id : intermediate.dataset.id;
            const nextSql = `SELECT lat, lon, 'Current SQL' AS notes FROM "${primary.dataset.id}"`;
            await _withWarmNative({
              tier,
              run: async (native) => {
                await _cacheSqlThenInvalidate({ id, nextSql });
                await _publish(visibility);
                expect(await _uploadedNotes(native)).toEqual(["Current SQL"]);
              },
            });
          },
        );

        it("blocks a live nested SQL edit that starts reading a held-back column", async () => {
          sqlById.set(
            intermediate.dataset.id,
            `SELECT lat, lon, 'Label' AS notes FROM "${secondary.dataset.id}"`,
          );
          mocks.claim.mockImplementationOnce(
            async ({ dashboard: current }: { dashboard: Dashboard.T }) => {
              await _cacheSqlThenInvalidate({
                id: intermediate.dataset.id,
                nextSql: `SELECT lat, lon, notes FROM "${secondary.dataset.id}"`,
              });
              return _claim(current);
            },
          );
          await _withWarmNative({
            tier,
            run: async () => {
              await expect(_publish(visibility)).rejects.toBeInstanceOf(
                PublishBlockedError,
              );
            },
          });
          expect(mocks.abort).toHaveBeenCalledOnce();
          expect(mocks.commit).not.toHaveBeenCalled();
          expect(mocks.uploadDataset).not.toHaveBeenCalled();
          expect(mocks.notify).not.toHaveBeenCalled();
        });
      },
    );

    it.each(["root", "nested"] as const)(
      "publishes current derived map %s SQL after invalidation",
      async (level) => {
        dashboard = root.dashboard;
        const id = level === "root" ? root.dataset.id : intermediate.dataset.id;
        await _withWarmNative({
          tier,
          run: async () => {
            await _cacheSqlThenInvalidate({
              id,
              nextSql: `SELECT lat, lon, 'Current SQL' AS notes FROM "${primary.dataset.id}"`,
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

    it("serves ordinary workspace rows from the warm relation", async () => {
      await _withWarmNative({
        tier,
        run: async () => {
          const result = await WorkspaceQuerySession.runQuery({
            rawSql: `SELECT notes FROM "${intermediate.dataset.id}"`,
            workspaceId: root.dataset.workspaceId,
          });
          expect(result.data).toEqual([{ notes: "B note" }]);
        },
      });
      expect(mocks.resolvedMappings).not.toHaveBeenCalled();
    });
  },
);

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});
