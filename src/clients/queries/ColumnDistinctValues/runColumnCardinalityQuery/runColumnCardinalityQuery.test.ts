import { Model } from "@avandar/models";
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { StructuredQuery } from "$/models/queries/StructuredQuery/StructuredQuery";
import { MAX_CARDINALITY_COLUMNS } from "@/clients/queries/ColumnDistinctValues/buildColumnCardinalitySql/buildColumnCardinalitySql";
import { runColumnCardinalityQuery } from "@/clients/queries/ColumnDistinctValues/runColumnCardinalityQuery/runColumnCardinalityQuery";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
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

function _makeColumn(
  options: Readonly<{
    datasetId: Dataset.Id;
    workspaceId: Workspace.Id;
    name: string;
  }>,
): QueryColumn.T {
  const { datasetId, workspaceId, name } = options;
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
  it("returns an empty record without calling runQuery when columns is empty", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const runQuery = vi.fn();

    const result = await runColumnCardinalityQuery({
      dataSource: dataset,
      columns: [],
      runQuery,
    });

    expect(runQuery).not.toHaveBeenCalled();
    expect(result).toEqual({});
  });

  it("queries unfiltered Dataset columns sorted alphabetically with neededColumnsByDatasetId capped at 50", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const columns = Array.from(
      { length: MAX_CARDINALITY_COLUMNS + 5 },
      (_, index) => {
        return _makeColumn({
          datasetId: dataset.id,
          workspaceId,
          name: `col_${String(index).padStart(2, "0")}`,
        });
      },
    );
    const runQuery = vi.fn().mockResolvedValue({
      columns: [],
      data: [{ distinct_0: 1n, distinct_1: 4n }],
    });

    const result = await runColumnCardinalityQuery({
      dataSource: dataset,
      columns: [...columns].reverse(),
      runQuery,
    });

    const call = runQuery.mock.calls[0]![0];
    expect(call.neededColumnsByDatasetId?.[dataset.id]).toHaveLength(
      MAX_CARDINALITY_COLUMNS,
    );
    expect(call.neededColumnsByDatasetId?.[dataset.id]?.[0]).toBe("col_00");
    expect(result).toEqual({ col_00: 1, col_01: 4 });
  });

  it("wraps filtered Dataset columns in a subquery and passes neededColumnsByDatasetId covering target and filter columns", async () => {
    const workspaceId = uuid<Workspace.Id>();
    const dataset = _makeDataset(workspaceId);
    const colA = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "country",
    });
    const colB = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "facility_type",
    });
    const filterCol = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "region",
    });
    const unusedCol = _makeColumn({
      datasetId: dataset.id,
      workspaceId,
      name: "unused_wide_col",
    });
    const filters: StructuredQuery.FilterGroup = {
      ...StructuredQuery.makeEmpty().filters,
      rules: [
        {
          type: "rule",
          id: "rule-1",
          columnId: filterCol.id,
          operator: "=",
          value: "North",
        },
      ],
    };
    const runQuery = vi.fn().mockResolvedValue({
      columns: [],
      data: [{ distinct_0: 1, distinct_1: 3 }],
    });

    const result = await runColumnCardinalityQuery({
      dataSource: dataset,
      columns: [colB, colA],
      filters,
      sourceColumns: [colA, colB, filterCol, unusedCol],
      runQuery,
    });

    const call = runQuery.mock.calls[0]![0];
    expect(call.neededColumnsByDatasetId).toEqual({
      [dataset.id]: ["country", "facility_type", "region"],
    });
    expect(call.rawSql).toContain('AS "_ava_cardinality_source"');
    expect(result).toEqual({ country: 1, facility_type: 3 });
  });
});
