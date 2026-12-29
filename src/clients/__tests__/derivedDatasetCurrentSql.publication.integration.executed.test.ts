/** Derived datasets show rows built from the current SQL of every level. */
import "fake-indexeddb/auto";
import { createWebLogger } from "@avandar/logger";
import { Model } from "@avandar/models";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import { where } from "@avandar/utils";
import { i18n } from "@lingui/core";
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
import { uuid } from "$/lib/uuid";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { forgetVirtualDatasetRecords } from "@/clients/datasets/source-datasets/forgetVirtualDatasetRecords/forgetVirtualDatasetRecords";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { DatasetParquetStorageClient } from "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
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
import type { Workspace } from "$/models/Workspace/Workspace";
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

    it("shows the localized publish failure notice for a circular derived dataset", async () => {
      const locale = i18n.locale || "en";
      i18n.loadAndActivate({
        locale: "es",
        messages: {
          "Unable to publish dashboard": "No se puede publicar el panel",
          "Some datasets are not synced online yet or failed to publish. {errorMessage}":
            "No se publicaron algunos conjuntos de datos. {errorMessage}",
        },
      });
      try {
        await _withWarmNative({
          tier,
          run: async () => {
            sqlById.set(
              intermediate.dataset.id,
              `SELECT lat, lon, notes FROM "${root.dataset.id}"`,
            );
            await expect(_publish()).rejects.toThrow("circular dependency");
            expect(mocks.commit).not.toHaveBeenCalled();
            expect(mocks.abort).toHaveBeenCalledOnce();
            expect(mocks.notify).toHaveBeenCalledWith({
              title: "No se puede publicar el panel",
              message: "No se publicaron algunos conjuntos de datos.",
            });
            const notice = mocks.notify.mock.calls[0]![0].message;
            expect(notice).not.toContain(root.dataset.id);
            expect(notice).not.toContain(intermediate.dataset.id);
            expect(notice).not.toContain("circular dependency");
            sqlById.set(intermediate.dataset.id, conceptSql);
            await forgetVirtualDatasetRecords(AvaQueryClient);
            const result = await WorkspaceQuerySession.runQuery({
              rawSql: `SELECT notes FROM "${root.dataset.id}"`,
              workspaceId: root.dataset.workspaceId,
              rebuildVirtualDatasets: true,
            });
            expect(result.data).toEqual([{ notes: "A note" }]);
          },
        });
      } finally {
        i18n.loadAndActivate({ locale, messages: {} });
      }
    });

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

it("completes a map-free physical dataset publish while an unrelated virtual read is pending", async () => {
  dashboard = {
    ...dashboard,
    config: {
      content: [
        {
          type: "DataViz",
          props: {
            id: "notes",
            nlQuery: { rawSql: `SELECT notes FROM "${primary.dataset.id}"` },
          },
        },
      ],
    },
  };
  settings = {
    version: 1,
    slices: { [primary.dataset.id]: { mode: "all_columns" } },
  };
  vi.spyOn(DatasetParquetStorageClient, "downloadDataset").mockResolvedValue(
    new Blob(["physical snapshot"]),
  );
  const unrelated = Promise.withResolvers<never[]>();
  const fetchUnrelated = (): Promise<never[]> => {
    return unrelated.promise;
  };
  const read = AvaQueryClient.fetchQuery({
    queryKey: VirtualDatasetClient.QueryKeys.getAll(
      where("workspace_id", "eq", uuid<Workspace.Id>()),
    ),
    queryFn: fetchUnrelated,
  });
  const published = _publish().then(() => {
    return "published";
  });
  try {
    expect(
      await Promise.race([
        published,
        new Promise<string>((resolve) => {
          return setTimeout(() => {
            return resolve("timeout");
          }, 100);
        }),
      ]),
    ).toBe("published");
    expect(mocks.commit).toHaveBeenCalledOnce();
  } finally {
    unrelated.resolve([]);
    await read;
    await published;
  }
});


it("stops publication when a nested live code-list read fails", async () => {
  sqlById.set(intermediate.dataset.id, `SELECT lat, lon, notes FROM "${primary.dataset.id}"`);
  const codeListId = uuid<DataDictionaryCodeList.Id>();
  const binding = {
    datasetId: primary.dataset.id,
    datasetColumnId: primary.datasetColumns[2]!.id,
    codeListId,
    mode: "convert",
    direction: "decode",
    keepsOriginal: false,
    valueOverrides: [],
  } as unknown as DictionaryBinding.T;
  vi.spyOn(DictionaryBindingClient, "getAll").mockImplementation(async (params) => {
    const ids = (params as { where: { dataset_id: { in: string[] } } }).where.dataset_id.in;
    return ids.includes(primary.dataset.id) ? [binding] : [];
  });
  const codeList = Model.make("DataDictionaryCodeList", {
    id: codeListId,
    isOrdered: false,
    pairs: [{ code: "A note", label: "New label", acceptedSpellings: [], isMissing: false }],
  } as DataDictionaryCodeList.T);
  AvaQueryClient.setQueryData(DataDictionaryCodeListClient.QueryKeys.getAll(where("id", "in", [codeListId])), [
    { ...codeList, pairs: [{ ...codeList.pairs[0]!, label: "Old label" }] },
  ]);
  const read = vi.spyOn(DataDictionaryCodeListClient, "getAll").mockRejectedValue(new Error("Code-list read failed"));
  await _withWarmNative({
    tier: "queryable",
    run: async (native) => {
      const physicalRows = await mocks.query(`SELECT * FROM "${primary.dataset.id}"`, { returnType: "parquet" });
      await DexieRelationCache.write({
        identity: {
          principal,
          relation: { kind: "dataset", id: primary.dataset.id },
          definition: undefined,
          sourceVersion: undefined,
        },
        columns: "all",
        payload: physicalRows,
        staleAt: undefined,
      });
      await native.connection.run(`DROP TABLE "ava_rows_${primary.dataset.id}"`);
      await native.connection.run(`DROP TABLE "${primary.dataset.id}"`);
      QueryableRelationColumns.forget(primary.dataset.id);
      await expect(_publish()).rejects.toThrow();
      expect(mocks.commit).not.toHaveBeenCalled();
      expect(mocks.abort).toHaveBeenCalledOnce();
      expect(mocks.notify).toHaveBeenCalled();
      read.mockResolvedValue([codeList]);
      await _publish();
      expect(await _uploadedNotes(native)).toEqual(["New label"]);
    },
  });
});
