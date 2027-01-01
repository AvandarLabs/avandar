/** Published virtual snapshots read the current workspace catalog. */
import "fake-indexeddb/auto";
import { createWebLogger } from "@avandar/logger";
import { Model } from "@avandar/models";
import { prop, where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { dehydrate, hydrate } from "@tanstack/react-query";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { uuid } from "$/lib/uuid";
import { DataPageParsers } from "$/models/DataPage/DataPageParsers";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { prepareMapSnapshots } from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapSnapshots";
import { publishDataPage } from "@/clients/dataPages/DataPageClient/publishDataPage";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { cacheOfflineColumns } from "@/clients/datasets/offlineColumnCatalog/offlineColumnCatalog";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getParquetNeededByDatasetId } from "@/clients/qetl/QueryMediator/relationLoading/getParquetNeededByDatasetId";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import { createLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { makeGadgetDataRequestFromBlock } from "@/views/DataPageView/gadgets/data/makeGadgetDataRequestFromBlock";
import { readUploadedNotes } from "./dataPageVirtualChartCache.helpers";
import { virtualChartCacheMocks as mocks } from "./dataPageVirtualChartCache.mocks";
import {
  allColumns,
  allDatasets,
  conceptId,
  intermediate,
  primary,
  principal,
  readNotes,
  secondary,
  resetCurrentSqlFixture,
  root,
  sqlById,
  withWarmNative,
} from "./derivedDatasetCurrentSql.fixtures";
import {
  createConceptPublicationFixture,
  createMapPublicationFixture,
} from "./mapPublication.fixtures";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";

beforeEach(async () => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  await resetCurrentSqlFixture();
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

async function _publish(): Promise<void> {
  const dataPage = {
    ...root.dataPage,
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
  const settings = { version: 1 as const, slices: {} };
  await publishDataPage({
    context: {
      clientLogger: createWebLogger({ enabled: false }),
      dbClient: AvaSupabase.db(),
      parsers: DataPageParsers,
      getDataPageById: async () => {
        return dataPage;
      },
      getPublishSettings: async () => {
        return { settings, updatedAt: undefined };
      },
      savePublishSettings: mocks.save,
      validateDataPageSlug: async () => {
        return { isValid: true };
      },
    },
    params: {
      dataPageId: dataPage.id,
      visibility: "public",
      publishSettings: { settings, expectedUpdatedAt: undefined },
    },
  });
}

it("publishes rows from a dataset added to a cached workspace catalog", async () => {
  await DatasetClient.withCache(AvaQueryClient)
    .withFetchQuery()
    .getAll(where("workspace_id", "eq", root.dataset.workspaceId));
  const added = createMapPublicationFixture({ name: "Added dataset" });
  allDatasets.push(added.dataset);
  allColumns.push(...added.datasetColumns);
  sqlById.set(
    intermediate.dataset.id,
    `SELECT lat, lon, notes FROM "${added.dataset.id}"`,
  );
  await withWarmNative({
    tier: "queryable",
    run: async (native) => {
      await native.connection.run(
        `CREATE TABLE "${added.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'Added note' AS notes`,
      );
      QueryableRelationColumns.remember({
        datasetId: added.dataset.id,
        columns: "all",
        staleAt: undefined,
      });
      await _publish();
      expect(
        await readUploadedNotes({
          ...native,
          datasetId: root.dataset.id,
          uploadDataset: mocks.uploadDataset,
        }),
      ).toEqual(["Added note"]);
    },
  });
});

it("publishes rows from a case type added to a cached workspace catalog", async () => {
  await ConceptClient.withCache(AvaQueryClient)
    .withFetchQuery()
    .getAll(where("workspace_id", "eq", root.dataset.workspaceId));
  const added = createConceptPublicationFixture(primary);
  const addedId = added.conceptAttributes[0]!.conceptId;
  mocks.concepts.mockResolvedValue([{ id: conceptId }, { id: addedId }]);
  mocks.attributes.mockResolvedValue(
    added.conceptAttributes.map((attribute) => {
      return {
        ...attribute,
        isIdentifier: attribute.name === "lat",
      };
    }),
  );
  mocks.mappings.mockResolvedValue(added.datasetColumnMappings);
  mocks.resolvedMappings.mockResolvedValue(added.datasetColumnMappings);
  sqlById.set(
    intermediate.dataset.id,
    `SELECT lat, lon, notes FROM "concept_${addedId}"`,
  );
  await withWarmNative({
    tier: "queryable",
    run: async (native) => {
      await _publish();
      expect(
        await readUploadedNotes({
          ...native,
          datasetId: root.dataset.id,
          uploadDataset: mocks.uploadDataset,
        }),
      ).toEqual(["A note"]);
    },
  });
});

await vi.hoisted(async () => {
  await import("./dataPageVirtualChartCache.mocks");
});

/** Dehydrates and rehydrates the query cache to simulate a page reload. */
function reloadQueryCache(): void {
  const cache = dehydrate(AvaQueryClient, {
    shouldDehydrateQuery: (query) => {
      return query.state.status === "success";
    },
  });
  AvaQueryClient.clear();
  hydrate(AvaQueryClient, cache);
}

it("serves cached columns and datasets offline across reloads after a publish", async () => {
  await withWarmNative({
    tier: "queryable",
    run: async () => {
      await readNotes({ datasetId: secondary.dataset.id });
      await WorkspaceQuerySession.runQuery({
        workspaceId: root.dataset.workspaceId,
        rawSql: `SELECT notes FROM "concept_${conceptId}"`,
      });
      await prepareMapSnapshots({
        dataPage: root.dataPage,
        visibility: "public",
      });
      expect(
        AvaQueryClient.getQueryCache()
          .findAll()
          .filter(prop("state.isInvalidated")),
      ).toEqual([]);
      mocks.online = false;
      [
        mocks.datasets,
        mocks.columns,
        mocks.concepts,
        mocks.virtualDatasets,
      ].forEach((read) => {
        read.mockRejectedValue(new Error("Failed to fetch"));
      });
      reloadQueryCache();
      expect(await readNotes({ datasetId: secondary.dataset.id })).toEqual([
        "B note",
      ]);
      reloadQueryCache();
      expect(await readNotes({ datasetId: secondary.dataset.id })).toEqual([
        "B note",
      ]);
    },
  });
});

it("serves cached ordinary rows offline after a failed publish", async () => {
  await withWarmNative({
    tier: "queryable",
    run: async () => {
      await readNotes({ datasetId: secondary.dataset.id });
      mocks.columns.mockRejectedValue(new Error("Failed to fetch"));
      await expect(
        prepareMapSnapshots({
          dataPage: root.dataPage,
          visibility: "public",
        }),
      ).rejects.toThrow();
      mocks.online = false;
      mocks.datasets.mockRejectedValue(new Error("Failed to fetch"));
      mocks.concepts.mockRejectedValue(new Error("Failed to fetch"));
      expect(await readNotes({ datasetId: secondary.dataset.id })).toEqual([
        "B note",
      ]);
    },
  });
});

it("reads fresh workspace datasets while an earlier dataset list fetch is in flight", async () => {
  const priorDatasets = [...allDatasets];
  const pending = Promise.withResolvers<typeof priorDatasets>();
  const started = Promise.withResolvers<void>();
  mocks.datasets.mockImplementationOnce(() => {
    started.resolve();
    return pending.promise;
  });
  const ordinary = DatasetClient.withCache(AvaQueryClient)
    .withFetchQuery()
    .getAll(where("workspace_id", "eq", root.dataset.workspaceId));
  await started.promise;
  const added = createMapPublicationFixture({ name: "Added dataset" });
  allDatasets.push(added.dataset);
  allColumns.push(...added.datasetColumns);
  sqlById.set(
    intermediate.dataset.id,
    `SELECT lat, lon, notes FROM "${added.dataset.id}"`,
  );
  await withWarmNative({
    tier: "queryable",
    run: async (native) => {
      await native.connection.run(
        `CREATE TABLE "${added.dataset.id}" AS SELECT 40::DOUBLE AS lat, -73::DOUBLE AS lon, 'Added note' AS notes`,
      );
      QueryableRelationColumns.remember({
        datasetId: added.dataset.id,
        columns: "all",
        staleAt: undefined,
      });
      const publication = _publish();
      await new Promise((resolve) => {
        setTimeout(resolve, 10);
      });
      pending.resolve(priorDatasets);
      await ordinary;
      await publication;
      expect(
        await readUploadedNotes({
          ...native,
          datasetId: root.dataset.id,
          uploadDataset: mocks.uploadDataset,
        }),
      ).toEqual(["Added note"]);
    },
  });
});

it("uses the exact cached dataset columns for offline projections when a page catalog disagrees", async () => {
  const { id: datasetId, workspaceId } = primary.dataset;
  await cacheOfflineColumns(workspaceId, async () => {
    return { datasets: [primary.dataset], columns: primary.datasetColumns };
  });
  AvaQueryClient.setQueryData(
    DatasetColumnClient.QueryKeys.getAll(where("dataset_id", "in", [datasetId])),
    primary.datasetColumns.map((column) => {
      return column.name === "notes" ? { ...column, name: "note" } : column;
    }),
  );
  mocks.online = false;

  const parquetColumns = await getParquetNeededByDatasetId({
    datasetColumnSource: "catalog",
    datasetIds: [datasetId],
    neededByDatasetId: { [datasetId]: ["note"] },
  });
  const replacements = await loadColumnReplacements([datasetId]);
  expect.soft(parquetColumns[datasetId]).toEqual(["notes"]);
  expect.soft(replacements.replacementsByDatasetId[datasetId]).toContainEqual({
    originalName: "notes",
    alias: "note",
  });
});

it("serves converted offline distinct values from cached bindings and page columns", async () => {
  const { id: datasetId, workspaceId } = primary.dataset;
  const otherId = secondary.dataset.id;
  const source = createLiveGadgetDataSource({ workspaceId });
  const binding = Model.make("DictionaryBinding", {
    id: uuid<DictionaryBinding.Id>(),
    workspaceId,
    datasetId,
    datasetColumnId: primary.datasetColumns[2]!.id,
    dictionaryId: undefined,
    entryId: undefined,
    codeListId: undefined,
    mode: "convert",
    direction: "decode",
    appliedDictionaryVersion: 1,
    createdAt: primary.dataset.createdAt,
    updatedAt: primary.dataset.updatedAt,
    keepsOriginal: false,
    valueOverrides: [],
    pinnedPairs: [
      {
        code: "A note",
        label: "Mapped note",
        acceptedSpellings: [],
        isMissing: false,
      },
    ],
    pinnedIsOrdered: false,
    replacedDataType: "varchar",
  });
  mocks.dictionaryBindings.mockImplementation(async (params) => {
    return params.where.dataset_id.in.includes(datasetId) ? [binding] : [];
  });
  await withWarmNative({
    tier: "queryable",
    run: async ({ connection }) => {
      const physicalRows = await mocks.query(`SELECT * FROM "${datasetId}"`, {
        returnType: "parquet",
      });
      await DexieRelationCache.write({
        identity: {
          principal,
          relation: { kind: "dataset", id: datasetId },
          definition: undefined,
          sourceVersion: undefined,
        },
        columns: "all",
        payload: physicalRows,
        staleAt: undefined,
      });
      await connection.run(`DROP TABLE "ava_rows_${datasetId}"`);
      await connection.run(`DROP TABLE "${datasetId}"`);
      QueryableRelationColumns.forget(datasetId);
      const request = makeGadgetDataRequestFromBlock({
        id: "chart",
        type: "gadget",
        kind: "chart",
        settings: {
          query: {
            sql: `SELECT notes FROM "${datasetId}" UNION ALL SELECT notes FROM "${otherId}"`,
          },
          columns: { keyedBy: "columnName", vizConfig: { vizType: "table" } },
        },
      });
      expect((await source.load(request, [])).status).toBe("ready");
      await source.getFields({
        datasetIds: [datasetId, otherId],
        mapIds: [],
        caseTypeIds: [],
      });
      const bindingKey = DictionaryBindingClient.QueryKeys.getAll({
        where: { dataset_id: { in: [datasetId] }, mode: { eq: "convert" } },
      });
      const valueRequest = {
        targets: [{ datasetId, columnName: "notes" }],
        limit: 10,
      };
      const converted = { values: ["Mapped note"], hasMore: false };
      expect(await source.getFieldValues(valueRequest)).toEqual(converted);
      expect(AvaQueryClient.getQueryData(bindingKey)).toEqual([binding]);
      AvaQueryClient.removeQueries({
        queryKey: DatasetColumnClient.QueryKeys.getAll(
          where("dataset_id", "in", [datasetId]),
        ),
        exact: true,
      });
      mocks.online = false;
      mocks.datasets
        .mockClear()
        .mockRejectedValue(new Error("unexpected live dataset read"));
      mocks.columns
        .mockClear()
        .mockRejectedValue(new Error("unexpected live column read"));
      mocks.dictionaryBindings
        .mockClear()
        .mockRejectedValue(new Error("unexpected live dictionary binding read"));
      expect(await source.getFieldValues(valueRequest)).toEqual(converted);
      expect(mocks.datasets).not.toHaveBeenCalled();
      expect(mocks.columns).not.toHaveBeenCalled();
      expect(mocks.dictionaryBindings).not.toHaveBeenCalled();
    },
  });
});
