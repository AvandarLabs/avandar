import { Model } from "@avandar/models";
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { MAX_CARDINALITY_COLUMNS } from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { runColumnCardinalityQuery } from "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

function _makeDataset(workspaceId: Workspace.Id): Dataset.T {
  const now = new Date().toISOString();
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    workspaceId,
    createdAt: now,
    updatedAt: now,
    name: "Facilities",
    description: undefined,
    sourceType: "csv_file",
    sourceUri: "facilities.csv",
    storagePath: "facilities.parquet",
    originalFileStoragePath: undefined,
    storageFormat: "parquet",
    status: "ready",
    rowCount: 14,
    fileSizeBytes: 1024,
    lastSyncedAt: now,
    ownerId: undefined,
    tableName: "dataset_facilities",
    syncError: undefined,
    openDataListingId: undefined,
    googleSheetsConfig: undefined,
    connectionId: undefined,
    sourceTableSchema: undefined,
    sourceTableName: undefined,
    parquetCacheStatus: undefined,
    parquetCacheError: undefined,
    parquetCacheUpdatedAt: undefined,
  });
}

function _makeColumn(
  datasetId: Dataset.Id,
  workspaceId: Workspace.Id,
  name: string,
): QueryColumn.T {
  const now = new Date().toISOString();
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId,
    workspaceId,
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: "VARCHAR",
    dataType: "varchar",
    detectedDataType: "VARCHAR",
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

describe("runColumnCardinalityQuery", () => {
  it("returns an empty map without calling runQuery when columns is empty", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const runQuery = vi.fn();

    const result = await runColumnCardinalityQuery({
      dataSource: dataset,
      columns: [],
      runQuery,
    });

    expect(runQuery).not.toHaveBeenCalled();
    expect(result.size).toBe(0);
  });

  it("queries unfiltered Dataset columns with neededColumnsByDatasetId capped at 50", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const columns = Array.from(
      { length: MAX_CARDINALITY_COLUMNS + 5 },
      (_, index) => {
        return _makeColumn(dataset.id, workspaceId, `col_${index}`);
      },
    );
    const runQuery = vi.fn().mockResolvedValue({
      columns: [],
      data: [{ distinct_0: 1n, distinct_1: 4n }],
    });

    const result = await runColumnCardinalityQuery({
      dataSource: dataset,
      columns,
      runQuery,
    });

    const call = runQuery.mock.calls[0]![0];
    expect(call.neededColumnsByDatasetId?.[dataset.id]).toHaveLength(
      MAX_CARDINALITY_COLUMNS,
    );
    expect(result.get(columns[0]!.id)).toBe(1);
    expect(result.get(columns[1]!.id)).toBe(4);
  });

  it("wraps filtered columns in a subquery and omits neededColumnsByDatasetId", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const colA = _makeColumn(dataset.id, workspaceId, "country");
    const colB = _makeColumn(dataset.id, workspaceId, "facility_type");
    const filters: StructuredQuery.FilterGroup = {
      ...StructuredQuery.makeEmpty().filters,
      rules: [
        {
          type: "rule",
          id: "rule-1",
          columnId: colA.id,
          operator: "=",
          value: "Peru",
        },
      ],
    };
    const runQuery = vi.fn().mockResolvedValue({
      columns: [],
      data: [{ distinct_0: 1, distinct_1: 3 }],
    });

    const result = await runColumnCardinalityQuery({
      dataSource: dataset,
      columns: [colA, colB],
      filters,
      sourceColumns: [colA, colB],
      runQuery,
    });

    const call = runQuery.mock.calls[0]![0];
    expect(call.neededColumnsByDatasetId).toBeUndefined();
    expect(call.rawSql).toContain('AS "_ava_cardinality_source"');
    expect(result.get(colA.id)).toBe(1);
    expect(result.get(colB.id)).toBe(3);
  });
});
