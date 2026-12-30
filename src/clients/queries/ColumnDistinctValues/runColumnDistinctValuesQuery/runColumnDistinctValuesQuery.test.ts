import { Model } from "@avandar/models";
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { runColumnDistinctValuesQuery } from "@/clients/queries/ColumnDistinctValues/runColumnDistinctValuesQuery/runColumnDistinctValuesQuery";
import { buildTrimmedTextSql } from "@/lib/sql/buildTrimmedTextSql/buildTrimmedTextSql";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

function _makeDataset(workspaceId: Workspace.Id): Dataset.T {
  const now = new Date().toISOString();
  return Model.make("Dataset", {
    id: uuid<Dataset.Id>(),
    workspaceId,
    createdAt: now,
    updatedAt: now,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
    name: "Facilities",
    sourceType: "csv_file",
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
  });
}

function _makeConcept(workspaceId: Workspace.Id): Concept.T {
  const now = new Date().toISOString();
  return Model.make("Concept", {
    id: uuid<Concept.Id>(),
    workspaceId,
    ownerId: uuid<User.Id>(),
    createdAt: now,
    updatedAt: now,
    name: "Sites",
    description: undefined,
    allowManualCreation: true,
    defaultStatusId: uuid<ConceptStatus.Id>(),
  });
}

function _makeColumn(
  options: Readonly<{
    datasetId: Dataset.Id;
    workspaceId: Workspace.Id;
    name: string;
    dataType?: AvaDataType.T;
  }>,
): QueryColumn.T {
  const { datasetId, workspaceId, name, dataType = "varchar" } = options;
  const now = new Date().toISOString();
  const duckDbType = AvaDataType.toDuckDbTypeSql(dataType);
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId,
    workspaceId,
    createdAt: now,
    updatedAt: now,
    name,
    originalName: name,
    originalDataType: duckDbType,
    dataType,
    detectedDataType: duckDbType,
    description: undefined,
    columnIdx: 0,
  });
  return QueryColumn.makeFromDatasetColumn(baseColumn);
}

describe("runColumnDistinctValuesQuery", () => {
  it("queries an unfiltered Dataset table directly with neededColumnsByDatasetId and signal", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const column = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "facility_type",
    });
    const controller = new AbortController();
    const runQuery = vi.fn().mockResolvedValue({
      columns: [],
      data: [
        {
          value: "Clinic",
          row_count: 6n,
          total_distinct_count: 12n,
          total_row_count: 30n,
        },
        {
          value: "Hospital",
          row_count: 4n,
          total_distinct_count: 12n,
          total_row_count: 30n,
        },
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
    expect(call.rawSql).toContain(
      `${buildTrimmedTextSql('"facility_type"')} AS "value"`,
    );
    expect(result).toEqual({
      values: [
        { value: "Clinic", count: 6 },
        { value: "Hospital", count: 4 },
      ],
      totalDistinctCount: 12,
      totalRowCount: 30,
      hasMore: true,
    });
  });

  it("queries an unfiltered Concept relation without neededColumnsByDatasetId", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const concept = _makeConcept(workspaceId);
    const column = _makeColumn({
      datasetId: uuid<Dataset.Id>(),
      workspaceId,
      name: "status",
    });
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

  it("wraps a filtered StructuredQuery as a subquery and passes neededColumnsByDatasetId covering target and filter columns", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const categoryCol = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "facility_type",
    });
    const countryCol = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "country",
    });
    const unusedCol = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "unused_notes",
    });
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
      sourceColumns: [categoryCol, countryCol, unusedCol],
      runQuery,
    });

    const call = runQuery.mock.calls[0]![0];
    expect(call.neededColumnsByDatasetId).toEqual({
      [dataset.id]: ["facility_type", "country"],
    });
    expect(call.rawSql).toContain('AS "_ava_distinct_source"');
    expect(call.rawSql).toContain("Peru");
    expect(result.values).toEqual([{ value: "Clinic", count: 3 }]);
  });

  it("propagates abort rejection when the signal aborts", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const column = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "facility_type",
    });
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
