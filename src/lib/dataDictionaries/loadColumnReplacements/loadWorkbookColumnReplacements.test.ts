import { describe, expect, it } from "vitest";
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
} from "./__tests__/loadColumnReplacements.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const { loadSavedXlsxProjection, loadColumnReplacements } =
  await import("./loadColumnReplacements");

describe("workbook column replacements", () => {
  it("recovers physical workbook types when the batch lookup fails", async () => {
    columnsGetAllMock.mockResolvedValue([
      { ...GENDER, detectedDataType: "VARCHAR" },
    ]);
    physicalBulkGetMock.mockRejectedValueOnce(new Error("batch read failed"));
    physicalGetMock.mockResolvedValueOnce({
      xlsxPhysicalColumns: [{ column_name: "GENDER", column_type: "BIGINT" }],
    });
    const loaded = await loadColumnReplacements([DATASET_ID]);
    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      { originalName: "GENDER", alias: undefined, dataType: "VARCHAR" },
    ]);
  });

  it("fails visibly when neither physical metadata lookup is available", async () => {
    physicalBulkGetMock.mockRejectedValueOnce(new Error("batch read failed"));
    physicalGetMock.mockRejectedValueOnce(new Error("individual read failed"));
    await expect(loadColumnReplacements([DATASET_ID])).rejects.toThrow(
      "individual read failed",
    );
  });

  it("tolerates missing conversions for an unrelated joined relation", async () => {
    const workbookId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    columnsGetAllMock.mockResolvedValue([
      GENDER,
      {
        ...GENDER,
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        datasetId: workbookId,
      },
    ]);
    physicalBulkGetMock.mockResolvedValue([
      undefined,
      {
        xlsxPhysicalColumns: [{ column_name: "GENDER", column_type: "BIGINT" }],
      },
    ]);
    bindingsGetAllMock.mockResolvedValue([makeBinding()]);
    const loaded = await loadColumnReplacements([DATASET_ID, workbookId]);
    expect(loaded.replacementsByDatasetId[workbookId]).toEqual([
      { originalName: "GENDER", alias: undefined, dataType: "VARCHAR" },
    ]);
  });

  it("uses fresh resync choices on the next single and joined query even with stale cached catalog rows", async () => {
    const otherId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
    const other = {
      ...GENDER,
      datasetId: otherId,
      name: "Other",
      id: "12345678-1234-1234-1234-123456789012" as DatasetColumn.Id,
    };
    const multiKey = [
      "DatasetColumnClient",
      "getAll",
      { where: { dataset_id: { in: [DATASET_ID, otherId] } } },
    ];
    AvaQueryClient.setQueryData(COLUMNS_QUERY_KEY, [
      { ...GENDER, name: "Old", detectedDataType: "VARCHAR" },
    ]);
    AvaQueryClient.setQueryData(multiKey, [
      { ...GENDER, name: "Old", detectedDataType: "VARCHAR" },
      other,
    ]);
    const current = {
      ...GENDER,
      name: "New",
      detectedDataType: "VARCHAR" as const,
    };
    await loadSavedXlsxProjection({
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
      const loaded = await loadColumnReplacements(ids);
      expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
        { originalName: "GENDER", alias: "New", dataType: "VARCHAR" },
      ]);
    }
  });
});
