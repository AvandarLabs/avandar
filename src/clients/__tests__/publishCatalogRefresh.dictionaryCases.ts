import { Model } from "@avandar/models";
import { where } from "@avandar/utils";
import { dehydrate, hydrate } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { createLiveGadgetDataSource } from "@/views/DataPageView/gadgets/data/createLiveGadgetDataSource/createLiveGadgetDataSource";
import { makeGadgetDataRequestFromBlock } from "@/views/DataPageView/gadgets/data/makeGadgetDataRequestFromBlock";
import { virtualChartCacheMocks as mocks } from "./dataPageVirtualChartCache.mocks";
import {
  primary,
  principal,
  secondary,
  withWarmNative,
} from "./derivedDatasetCurrentSql.fixtures";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

function _restoreOfflineCatalog(): void {
  const onlineCatalog = dehydrate(AvaQueryClient);
  AvaQueryClient.clear();
  hydrate(AvaQueryClient, onlineCatalog);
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
  mocks.dictionaryCodeLists
    .mockClear()
    .mockRejectedValue(new Error("unexpected live dictionary code-list read"));
}

async function _assertOfflineDictionaryConversions({
  source,
  datasetId,
  codeListId,
  kind,
}: Readonly<{
  source: ReturnType<typeof createLiveGadgetDataSource>;
  datasetId: Dataset.Id;
  codeListId: DataDictionaryCodeList.Id;
  kind: "pinned" | "live";
}>): Promise<void> {
  const bindingKey = DictionaryBindingClient.QueryKeys.getAll({
    where: { dataset_id: { in: [datasetId] }, mode: { eq: "convert" } },
  });
  const codeListKey = DataDictionaryCodeListClient.QueryKeys.getAll(
    where("id", "in", [codeListId]),
  );
  const valueRequest = {
    targets: [{ datasetId, columnName: "notes" }],
    limit: 10,
  };
  const converted = { values: ["Mapped note"], hasMore: false };
  expect(AvaQueryClient.getQueryData(bindingKey)).toBeUndefined();
  expect(AvaQueryClient.getQueryData(codeListKey)).toBeUndefined();
  expect(mocks.dictionaryBindings).toHaveBeenCalledOnce();
  expect(mocks.dictionaryCodeLists).toHaveBeenCalledTimes(
    kind === "live" ? 1 : 0,
  );
  AvaQueryClient.removeQueries({
    queryKey: DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "in", [datasetId]),
    ),
    exact: true,
  });
  _restoreOfflineCatalog();
  expect.soft(await source.getFieldValues(valueRequest)).toEqual(converted);
  expect.soft(mocks.datasets).not.toHaveBeenCalled();
  expect.soft(mocks.columns).not.toHaveBeenCalled();
  expect.soft(mocks.dictionaryBindings).not.toHaveBeenCalled();
  expect.soft(mocks.dictionaryCodeLists).not.toHaveBeenCalled();
}

it.each(["pinned", "live"] as const)(
  "serves %s dictionary conversions offline after opening a chart with more datasets",
  async (kind) => {
    const { id: datasetId, workspaceId } = primary.dataset;
    const otherId = secondary.dataset.id;
    const source = createLiveGadgetDataSource({ workspaceId });
    const primaryList = Model.make("DataDictionaryCodeList", {
      id: uuid<DataDictionaryCodeList.Id>(),
      workspaceId,
      dictionaryId: uuid<DataDictionary.Id>(),
      name: "Primary notes",
      isOrdered: false,
      createdAt: primary.dataset.createdAt,
      updatedAt: primary.dataset.updatedAt,
      pairs: [
        {
          code: "A note",
          label: "Mapped note",
          acceptedSpellings: [],
          isMissing: false,
        },
      ],
    });
    const secondaryList = {
      ...primaryList,
      id: uuid<DataDictionaryCodeList.Id>(),
      name: "Secondary notes",
    };
    const bindings = [primary, secondary].map((fixture, index) => {
      const codeList = index === 0 ? primaryList : secondaryList;
      return Model.make("DictionaryBinding", {
        id: uuid<DictionaryBinding.Id>(),
        workspaceId,
        datasetId: fixture.dataset.id,
        datasetColumnId: fixture.datasetColumns[2]!.id,
        dictionaryId: codeList.dictionaryId,
        entryId: undefined,
        codeListId: kind === "live" ? codeList.id : undefined,
        mode: "convert",
        direction: "decode",
        appliedDictionaryVersion: 1,
        createdAt: fixture.dataset.createdAt,
        updatedAt: fixture.dataset.updatedAt,
        keepsOriginal: false,
        valueOverrides: [],
        pinnedPairs: kind === "pinned" ? codeList.pairs : undefined,
        pinnedIsOrdered: kind === "pinned" ? false : undefined,
        replacedDataType: "varchar",
      });
    });
    mocks.dictionaryBindings.mockImplementation(async (params) => {
      return bindings.filter((binding) => {
        return params.where.dataset_id.in.includes(binding.datasetId);
      });
    });
    mocks.dictionaryCodeLists.mockImplementation(async (params) => {
      return [primaryList, secondaryList].filter(({ id }) => {
        return params.where.id.in.includes(id);
      });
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
        await _assertOfflineDictionaryConversions({
          source,
          datasetId,
          codeListId: primaryList.id,
          kind,
        });
      },
    });
  },
);
