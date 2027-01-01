import "fake-indexeddb/auto";
import { createWebLogger } from "@avandar/logger";
import { prop, where } from "@avandar/utils";
import { i18n } from "@lingui/core";
import { dehydrate, hydrate } from "@tanstack/react-query";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { DataPageParsers } from "$/models/DataPage/DataPageParsers";
import { prepareMapSnapshots } from "@/clients/dataPages/DataPageClient/dataPageSnapshotHelpers/dataPageMapSnapshots";
import { publishDataPage } from "@/clients/dataPages/DataPageClient/publishDataPage";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { OfflineColumnCatalog } from "@/clients/datasets/OfflineColumnCatalog/OfflineColumnCatalog";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getParquetNeededByDatasetId } from "@/clients/qetl/QueryMediator/relationLoading/getParquetNeededByDatasetId";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import { readUploadedNotes } from "./dataPageVirtualChartCache.helpers";
import { virtualChartCacheMocks as mocks } from "./dataPageVirtualChartCache.mocks";
import {
  allColumns,
  allDatasets,
  conceptId,
  intermediate,
  primary,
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
  await OfflineColumnCatalog.rememberWorkspaceColumns({
    workspaceId,
    read: async () => {
      return { datasets: [primary.dataset], columns: primary.datasetColumns };
    },
  });
  AvaQueryClient.setQueryData(
    DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "in", [datasetId]),
    ),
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

await import("./publishCatalogRefresh.dictionaryCases");
