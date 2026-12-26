import { Model } from "@avandar/models";
import { QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  COLUMNS_QUERY_KEY,
  bindingsGetAllMock,
  columnsGetAllMock,
  physicalGetMock,
  physicalBulkGetMock,
  DATASET_ID,
  GENDER,
  makeBinding,
} from "./loadColumnReplacements.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const { LoadColumnReplacements } = await import("../LoadColumnReplacements");

describe("workbook column replacements", () => {
  it("recovers physical workbook types when the batch lookup fails", async () => {
    columnsGetAllMock.mockResolvedValue([
      Model.make("DatasetColumn", { ...GENDER, detectedDataType: "VARCHAR" }),
    ]);
    physicalBulkGetMock.mockRejectedValueOnce(new Error("batch read failed"));
    physicalGetMock.mockResolvedValueOnce({
      xlsxPhysicalColumns: [{ column_name: "GENDER", column_type: "BIGINT" }],
    });
    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
    ]);
    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      { originalName: "GENDER", alias: undefined, dataType: "VARCHAR" },
    ]);
  });

  it("fails visibly when neither physical metadata lookup is available", async () => {
    physicalBulkGetMock.mockRejectedValueOnce(new Error("batch read failed"));
    physicalGetMock.mockRejectedValueOnce(new Error("individual read failed"));
    await expect(
      LoadColumnReplacements.loadColumnReplacements([DATASET_ID]),
    ).rejects.toThrow("individual read failed");
  });

  it("tolerates missing conversions for an unrelated joined relation", async () => {
    const workbookId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    columnsGetAllMock.mockResolvedValue([
      GENDER,
      Model.make("DatasetColumn", {
        ...GENDER,
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        datasetId: workbookId,
      }),
    ]);
    physicalBulkGetMock.mockResolvedValue([
      undefined,
      {
        xlsxPhysicalColumns: [{ column_name: "GENDER", column_type: "BIGINT" }],
      },
    ]);
    bindingsGetAllMock.mockResolvedValue([makeBinding()]);
    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
      workbookId,
    ]);
    expect(loaded.replacementsByDatasetId[workbookId]).toEqual([
      { originalName: "GENDER", alias: undefined, dataType: "VARCHAR" },
    ]);
  });

  it("settles first-fetch observers for the affected workbook and unrelated datasets", async () => {
    const otherId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    const other = Model.make("DatasetColumn", {
      ...GENDER,
      datasetId: otherId,
      name: "Other",
    });
    const current = Model.make("DatasetColumn", { ...GENDER, name: "New" });
    const stale = Model.make("DatasetColumn", { ...GENDER, name: "Old" });
    const pending = Promise.withResolvers<DatasetColumn.T[]>();
    const unrelated = new QueryObserver(AvaQueryClient, {
      queryKey: [
        "DatasetColumnClient",
        "getAll",
        { where: { dataset_id: { in: [otherId] } } },
      ],
      queryFn: () => {
        return pending.promise;
      },
    });
    const first = Promise.withResolvers<DatasetColumn.T[]>();
    const mixed = new QueryObserver(AvaQueryClient, {
      queryKey: [
        "DatasetColumnClient",
        "getAll",
        { where: { dataset_id: { in: [DATASET_ID, otherId] } } },
      ],
      queryFn: vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockResolvedValue([current, other]),
    });
    const single = new QueryObserver(AvaQueryClient, {
      queryKey: COLUMNS_QUERY_KEY,
      queryFn: () => {
        return first.promise;
      },
    });
    const stops = [unrelated, mixed, single].map((observer) => {
      return observer.subscribe(() => {});
    });
    try {
      const { refreshWorkbookColumnCache } =
        await import("../refreshWorkbookColumnCache");
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [current],
      });
      pending.resolve([other]);
      first.resolve([stale]);
      await vi.waitFor(() => {
        expect(unrelated.getCurrentResult().data).toEqual([other]);
        expect(mixed.getCurrentResult().data).toEqual([other, current]);
        expect(single.getCurrentResult().data).toEqual([current]);
      });
    } finally {
      stops.forEach((stop) => {
        return stop();
      });
    }
  });

  it("retries an affected first-fetch query reader without an observer or snapshot", async () => {
    const otherId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    const current = Model.make("DatasetColumn", { ...GENDER, name: "New" });
    const other = Model.make("DatasetColumn", {
      ...GENDER,
      datasetId: otherId,
      name: "Other",
    });
    const first = Promise.withResolvers<DatasetColumn.T[]>();
    columnsGetAllMock
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce([current, other]);
    physicalBulkGetMock.mockResolvedValue([
      {
        xlsxPhysicalColumns: [{ column_name: "GENDER", column_type: "BIGINT" }],
      },
      undefined,
    ]);
    const loading = LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
      otherId,
    ]);
    await vi.waitFor(() => {
      return expect(columnsGetAllMock).toHaveBeenCalledTimes(1);
    });
    const { refreshWorkbookColumnCache } =
      await import("../refreshWorkbookColumnCache");
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [current],
    });
    first.resolve([
      Model.make("DatasetColumn", { ...GENDER, name: "Old" }),
      other,
    ]);
    const result = await loading;
    expect(result.replacementsByDatasetId[DATASET_ID]).toEqual([
      { originalName: "GENDER", alias: "New", dataType: "VARCHAR" },
    ]);
    expect(result.replacementsByDatasetId[otherId]).toEqual([
      { originalName: "GENDER", alias: "Other", dataType: "VARCHAR" },
    ]);
  });

  it("uses fresh resync choices on the next single and joined query even with stale cached catalog rows", async () => {
    const otherId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    const other = Model.make("DatasetColumn", {
      ...GENDER,
      datasetId: otherId,
      name: "Other",
      id: "12345678-1234-1234-1234-123456789012" as DatasetColumn.Id,
    });
    const multiKey = [
      "DatasetColumnClient",
      "getAll",
      { where: { dataset_id: { in: [DATASET_ID, otherId] } } },
    ];
    AvaQueryClient.setQueryData(COLUMNS_QUERY_KEY, [
      Model.make("DatasetColumn", {
        ...GENDER,
        name: "Old",
        detectedDataType: "VARCHAR",
      }),
    ]);
    AvaQueryClient.setQueryData(multiKey, [
      Model.make("DatasetColumn", {
        ...GENDER,
        name: "Old",
        detectedDataType: "VARCHAR",
      }),
      other,
    ]);
    const current = Model.make("DatasetColumn", {
      ...GENDER,
      name: "New",
      detectedDataType: "VARCHAR" as const,
    });
    await LoadColumnReplacements.loadSavedXlsxProjection({
      datasetId: DATASET_ID,
      columns: [current],
      physicalColumns: [
        {
          column_name: "GENDER",
          column_type: "BIGINT",
          key: null,
          null: "YES",
          default: null,
          extra: null,
        },
      ],
    });
    physicalBulkGetMock.mockImplementation(async (ids: string[]) => {
      return ids.map((id) => {
        return id === DATASET_ID
          ? {
              xlsxPhysicalColumns: [
                { column_name: "GENDER", column_type: "BIGINT" },
              ],
            }
          : undefined;
      });
    });
    columnsGetAllMock.mockRejectedValue(
      new Error("catalog unavailable after resync"),
    );
    for (const ids of [[DATASET_ID], [DATASET_ID, otherId]]) {
      const loaded = await LoadColumnReplacements.loadColumnReplacements(ids);
      expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
        { originalName: "GENDER", alias: "New", dataType: "VARCHAR" },
      ]);
    }
  });
});
