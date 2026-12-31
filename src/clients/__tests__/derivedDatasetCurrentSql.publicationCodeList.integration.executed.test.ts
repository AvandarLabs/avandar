/** Publication fails closed when a nested live code-list read fails. */
import "fake-indexeddb/auto";
import { createWebLogger } from "@avandar/logger";
import { Model } from "@avandar/models";
import { where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { DashboardParsers } from "$/models/Dashboard/DashboardParsers";
import { publishDashboard } from "@/clients/dashboards/DashboardClient/publishDashboard";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import {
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
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { WarmNativeRun } from "./dashboardVirtualChartCache.helpers";

await vi.hoisted(async () => {
  await import("./dashboardVirtualChartCache.mocks");
});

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
  i18n.loadAndActivate({ locale: "en", messages: {} });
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

async function _uploadedNotes(
  native: Readonly<WarmNativeRun>,
): Promise<unknown[]> {
  return readUploadedNotes({
    ...native,
    datasetId: root.dataset.id,
    uploadDataset: mocks.uploadDataset,
  });
}

function _makeLiveBinding(): DictionaryBinding.T {
  return Model.make("DictionaryBinding", {
    id: uuid<DictionaryBinding.Id>(),
    workspaceId: root.dataset.workspaceId,
    datasetId: primary.dataset.id,
    datasetColumnId: primary.datasetColumns[2]!.id,
    dictionaryId: uuid<DataDictionary.Id>(),
    entryId: uuid<DataDictionaryEntry.Id>(),
    codeListId: uuid<DataDictionaryCodeList.Id>(),
    mode: "convert",
    direction: "decode",
    appliedDictionaryVersion: 1,
    createdAt: "2026-12-27T00:00:00.000Z",
    updatedAt: "2026-12-27T00:00:00.000Z",
    keepsOriginal: false,
    valueOverrides: [],
    pinnedPairs: undefined,
    pinnedIsOrdered: undefined,
    replacedDataType: "varchar",
  });
}

function _mockPrimaryBinding(binding: DictionaryBinding.T): void {
  vi.spyOn(DictionaryBindingClient, "getAll").mockImplementation(
    async (params) => {
      const ids = (params as { where: { dataset_id: { in: string[] } } }).where
        .dataset_id.in;
      return ids.includes(primary.dataset.id) ? [binding] : [];
    },
  );
}

function _setUpLiveBinding(): {
  binding: DictionaryBinding.T;
  codeList: DataDictionaryCodeList.T;
} {
  sqlById.set(
    intermediate.dataset.id,
    `SELECT lat, lon, notes FROM "${primary.dataset.id}"`,
  );
  const binding = _makeLiveBinding();
  _mockPrimaryBinding(binding);
  const codeList: DataDictionaryCodeList.T = Model.make(
    "DataDictionaryCodeList",
    {
      id: binding.codeListId!,
      workspaceId: root.dataset.workspaceId,
      dictionaryId: binding.dictionaryId!,
      name: "Notes",
      isOrdered: false,
      pairs: [
        {
          code: "A note",
          label: "New label",
          acceptedSpellings: [],
          isMissing: false,
        },
      ],
      createdAt: "2026-12-27T00:00:00.000Z",
      updatedAt: "2026-12-27T00:00:00.000Z",
    },
  );
  return { binding, codeList };
}

async function _seedLiveRows(native: Readonly<WarmNativeRun>): Promise<void> {
  const physicalRows = await mocks.query(
    `SELECT * FROM "${primary.dataset.id}"`,
    { returnType: "parquet" },
  );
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
}

async function _withLiveNative(
  run: (native: Readonly<WarmNativeRun>) => Promise<void>,
): Promise<void> {
  await withWarmNative({
    tier: "queryable",
    primaryDatasetId: primary.dataset.id,
    secondaryDatasetId: secondary.dataset.id,
    intermediateDatasetId: intermediate.dataset.id,
    principal,
    sqlById,
    mocks,
    run: async (native) => {
      await _seedLiveRows(native);
      await run(native);
    },
  });
}

it("stops publication when a nested live code-list read fails", async () => {
  const { codeList } = _setUpLiveBinding();
  AvaQueryClient.setQueryData(
    DataDictionaryCodeListClient.QueryKeys.getAll(
      where("id", "in", [codeList.id]),
    ),
    [{ ...codeList, pairs: [{ ...codeList.pairs[0]!, label: "Old label" }] }],
  );
  const read = vi
    .spyOn(DataDictionaryCodeListClient, "getAll")
    .mockRejectedValue(new Error("Code-list read failed"));
  await _withLiveNative(async (native) => {
    await expect(_publish()).rejects.toThrow();
    expect(mocks.commit).not.toHaveBeenCalled();
    expect(mocks.abort).toHaveBeenCalledOnce();
    expect(mocks.notify).toHaveBeenCalled();
    read.mockResolvedValue([codeList]);
    await _publish();
    expect(await _uploadedNotes(native)).toEqual(["New label"]);
  });
});

it("stops publication when a nested live code list is absent and publishes pinned pairs on retry", async () => {
  const { binding } = _setUpLiveBinding();
  const read = vi
    .spyOn(DataDictionaryCodeListClient, "getAll")
    .mockResolvedValue([]);
  await _withLiveNative(async (native) => {
    await expect(_publish()).rejects.toThrow();
    expect(mocks.uploadDataset).not.toHaveBeenCalled();
    expect(mocks.commit).not.toHaveBeenCalled();
    expect(mocks.abort).toHaveBeenCalledOnce();
    expect(mocks.notify).toHaveBeenCalled();
    _mockPrimaryBinding({
      ...binding,
      codeListId: undefined,
      pinnedPairs: [
        {
          code: "A note",
          label: "Pinned label",
          acceptedSpellings: [],
          isMissing: false,
        },
      ],
      pinnedIsOrdered: false,
    });
    read.mockClear();
    await _publish();
    expect(await _uploadedNotes(native)).toEqual(["Pinned label"]);
    expect(read).not.toHaveBeenCalled();
  });
});
