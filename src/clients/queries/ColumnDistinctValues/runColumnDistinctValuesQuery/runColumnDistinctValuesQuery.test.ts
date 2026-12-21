import { Model } from "@avandar/models";
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { runColumnDistinctValuesQuery } from "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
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

function _makeConcept(workspaceId: Workspace.Id): Concept.T {
  const now = new Date().toISOString();
  return Model.make("Concept", {
    id: uuid<Concept.Id>(),
    workspaceId,
    createdAt: now,
    updatedAt: now,
    name: "Sites",
    description: undefined,
    slug: "sites",
  });
}

function _makeColumn(
  datasetId: Dataset.Id,
  workspaceId: Workspace.Id,
  name: string,
  dataType: DatasetColumn.T["dataType"] = "varchar",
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
    originalDataType: dataType.toUpperCase(),
    dataType,
    detectedDataType: dataType.toUpperCase(),
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

describe("runColumnDistinctValuesQuery", () => {
  it("queries an unfiltered Dataset table directly with neededColumnsByDatasetId and signal", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const column = _makeColumn(dataset.id, workspaceId, "facility_type");
    const controller = new AbortController();
    const runQuery = vi.fn().mockResolvedValue({
      columns: [],
      data: [
        { value: "Clinic", row_count: 6n, total_distinct_count: 12n },
        { value: "Hospital", row_count: 4n, total_distinct_count: 12n },
      ],
    });

    const result = await runColumnDistinctValuesQuery({
      dataSource: dataset,
      column,
      limit: 10,
      signal: controller.signal,
      runQuery,
    });

    expect(runQuery).toHaveBeenCalledTimes(1);
    const call = runQuery.mock.calls[0]![0];
    expect(call.workspaceId).toBe(workspaceId);
    expect(call.signal).toBe(controller.signal);
    expect(call.neededColumnsByDatasetId).toEqual({
      [dataset.id]: ["facility_type"],
    });
    expect(call.rawSql).toContain(`FROM "${dataset.id}"`);
    expect(call.rawSql).toContain('trim("facility_type") AS "value"');
    expect(result).toEqual({
      values: [
        { value: "Clinic", count: 6 },
        { value: "Hospital", count: 4 },
      ],
      totalDistinctCount: 12,
      hasMore: true,
    });
  });

  it("queries an unfiltered Concept relation without neededColumnsByDatasetId", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const concept = _makeConcept(workspaceId);
    const column = _makeColumn(uuid<Dataset.Id>(), workspaceId, "status");
    const runQuery = vi.fn().mockResolvedValue({ columns: [], data: [] });

    await runColumnDistinctValuesQuery({
      dataSource: concept,
      column,
      limit: 10,
      runQuery,
    });

    const call = runQuery.mock.calls[0]![0];
    expect(call.neededColumnsByDatasetId).toBeUndefined();
    expect(call.rawSql).toContain(`FROM "concept_${concept.id}"`);
  });

  it("wraps a filtered StructuredQuery as a subquery and omits neededColumnsByDatasetId", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const categoryCol = _makeColumn(dataset.id, workspaceId, "facility_type");
    const countryCol = _makeColumn(dataset.id, workspaceId, "country");
    const filters: StructuredQuery.FilterGroup = {
      ...StructuredQuery.makeEmpty().filters,
      rules: [
        {
          type: "rule",
          id: "rule-1",
          columnId: countryCol.id,
          operator: "=",
          value: "Peru",
        },
      ],
    };
    const runQuery = vi.fn().mockResolvedValue({
      columns: [],
      data: [{ value: "Clinic", row_count: 3, total_distinct_count: 1 }],
    });

    const result = await runColumnDistinctValuesQuery({
      dataSource: dataset,
      column: categoryCol,
      limit: 10,
      filters,
      sourceColumns: [categoryCol, countryCol],
      runQuery,
    });

    const call = runQuery.mock.calls[0]![0];
    expect(call.neededColumnsByDatasetId).toBeUndefined();
    expect(call.rawSql).toContain('AS "_ava_distinct_source"');
    expect(call.rawSql).toContain("Peru");
    expect(result.values).toEqual([{ value: "Clinic", count: 3 }]);
  });

  it("propagates abort rejection when the signal aborts", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const column = _makeColumn(dataset.id, workspaceId, "facility_type");
    const controller = new AbortController();
    const abortError = new DOMException("Aborted", "AbortError");
    const runQuery = vi.fn().mockRejectedValue(abortError);
    controller.abort();

    await expect(
      runColumnDistinctValuesQuery({
        dataSource: dataset,
        column,
        limit: 10,
        signal: controller.signal,
        runQuery,
      }),
    ).rejects.toThrow("Aborted");
  });
});
