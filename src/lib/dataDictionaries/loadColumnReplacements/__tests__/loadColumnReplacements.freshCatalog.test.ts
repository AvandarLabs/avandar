/** Fresh catalog reads for column projections and dictionary conversions. */
import { Model } from "@avandar/models";
import { where } from "@avandar/utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { getParquetNeededByDatasetId } from "@/clients/qetl/QueryMediator/relationLoading/getParquetNeededByDatasetId";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { createFreshColumnCatalog } from "@/lib/dataDictionaries/loadColumnReplacements/createFreshColumnCatalog";
import { loadColumnReplacements } from "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements";
import { readFreshDatasetColumns } from "@/lib/dataDictionaries/loadColumnReplacements/readFreshDatasetColumns";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  const makeClient = (name: string) => {
    return {
      getAll: vi.fn(),
      QueryKeys: {
        getAll: (params: unknown) => {
          return [name, "getAll", params];
        },
      },
      withCache: () => {
        return {};
      },
    };
  };
  return {
    columns: makeClient("DatasetColumnClient"),
    bindings: makeClient("DictionaryBindingClient"),
    codeLists: makeClient("DataDictionaryCodeListClient"),
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: mocks.columns };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return { DictionaryBindingClient: mocks.bindings };
});
vi.mock("@/clients/dataDictionaries/DataDictionaryCodeListClient", () => {
  return { DataDictionaryCodeListClient: mocks.codeLists };
});

const DATASET_A = "33333333-3333-4333-8333-333333333333" as Dataset.Id;
const DATASET_B = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const LIST_ID =
  "55555555-5555-4555-8555-555555555555" as DataDictionaryCodeList.Id;
const COLUMN = Model.make("DatasetColumn", {
  id: "11111111-1111-4111-8111-111111111111" as DatasetColumn.Id,
  datasetId: DATASET_A,
  workspaceId: "44444444-4444-4444-8444-444444444444" as Workspace.Id,
  createdAt: "2026-11-13T00:00:00.000Z",
  updatedAt: "2026-11-13T00:00:00.000Z",
  name: "GENDER",
  originalName: "GENDER",
  originalDataType: "BIGINT",
  detectedDataType: "BIGINT",
  dataType: "varchar",
  description: undefined,
  columnIdx: 0,
  dictionaryBindingId: undefined,
});
const CODE_LIST = createPartialDoubleForTest<DataDictionaryCodeList.T>({
  id: LIST_ID,
  isOrdered: false,
  pairs: [],
});
const BINDING = createPartialDoubleForTest<DictionaryBinding.T>({
  datasetId: DATASET_A,
  datasetColumnId: COLUMN.id,
  codeListId: LIST_ID,
  mode: "convert",
  direction: "decode",
  keepsOriginal: false,
  valueOverrides: [],
  pinnedPairs: undefined,
  pinnedIsOrdered: undefined,
  replacedDataType: "bigint",
});

beforeEach(() => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  mocks.columns.getAll.mockResolvedValue([COLUMN]);
  mocks.bindings.getAll.mockResolvedValue([BINDING]);
  mocks.codeLists.getAll.mockResolvedValue([CODE_LIST]);
});

afterEach(() => {
  vi.restoreAllMocks();
  AvaQueryClient.clear();
});

it("rejects when a requested live code list is absent from a fresh catalog read", async () => {
  mocks.codeLists.getAll.mockResolvedValue([]);
  const freshCatalog = createFreshColumnCatalog();
  await expect(
    loadColumnReplacements([DATASET_A], { freshCatalog }),
  ).rejects.toThrow(/Missing dictionary code lists/);
  expect(freshCatalog.codeListsById.size).toBe(0);
  expect(
    AvaQueryClient.getQueryData(
      DataDictionaryCodeListClient.QueryKeys.getAll(
        where("id", "in", [LIST_ID]),
      ),
    ),
  ).toBeUndefined();
});

it("accepts an existing fresh live code list with zero pairs", async () => {
  const result = await loadColumnReplacements([DATASET_A], {
    freshCatalog: createFreshColumnCatalog(),
  });
  expect(
    result.replacementsByDatasetId[DATASET_A]?.[0]?.valueMapping?.pairs,
  ).toEqual([]);
});

it("keeps a private rebuild's column conversions out of the shared cache", async () => {
  const freshCatalog = { ...createFreshColumnCatalog(), isPrivate: true };
  const result = await loadColumnReplacements([DATASET_A, DATASET_B], {
    freshCatalog,
  });
  expect(
    result.replacementsByDatasetId[DATASET_A]?.[0]?.valueMapping?.pairs,
  ).toEqual([]);
  expect(AvaQueryClient.getQueryCache().getAll()).toEqual([]);
});

it("shares fresh column reads across projection and replacement calls without redundant batch cache writes", async () => {
  const freshCatalog = createFreshColumnCatalog();
  const writes = vi.spyOn(AvaQueryClient, "setQueryData");
  await getParquetNeededByDatasetId({
    datasetColumnSource: "catalog",
    datasetIds: [DATASET_A],
    neededByDatasetId: { [DATASET_A]: ["GENDER"] },
    freshColumnCatalog: freshCatalog,
  });
  await loadColumnReplacements([DATASET_A], { freshCatalog });
  expect(mocks.columns.getAll).toHaveBeenCalledExactlyOnceWith(
    where("dataset_id", "in", [DATASET_A]),
  );
  const columnWrites = writes.mock.calls.filter(([key]) => {
    return key[0] === "DatasetColumnClient";
  });
  expect(columnWrites).toEqual([
    [
      DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "in", [DATASET_A]),
      ),
      [COLUMN],
    ],
  ]);
});

it("writes singleton and ordered batch cache entries for overlapping fresh column reads", async () => {
  const freshCatalog = createFreshColumnCatalog();
  const columnB = { ...COLUMN, datasetId: DATASET_B };
  mocks.columns.getAll
    .mockResolvedValueOnce([COLUMN])
    .mockResolvedValueOnce([columnB]);
  await readFreshDatasetColumns({ datasetIds: [DATASET_A], freshCatalog });
  expect(
    await readFreshDatasetColumns({
      datasetIds: [DATASET_B, DATASET_A],
      freshCatalog,
    }),
  ).toEqual([columnB, COLUMN]);
  expect(mocks.columns.getAll).toHaveBeenNthCalledWith(
    2,
    where("dataset_id", "in", [DATASET_B]),
  );
  expect(
    AvaQueryClient.getQueryData(
      DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "in", [DATASET_B]),
      ),
    ),
  ).toEqual([columnB]);
  expect(
    AvaQueryClient.getQueryData(
      DatasetColumnClient.QueryKeys.getAll(
        where("dataset_id", "in", [DATASET_B, DATASET_A]),
      ),
    ),
  ).toEqual([columnB, COLUMN]);
});
