import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getDefaultCategoricalColumn } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getDefaultCategoricalColumn/getDefaultCategoricalColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

function _makeColumn(
  options: Readonly<{ name: string; dataType?: AvaDataType.T }>,
): QueryColumn.T {
  const { name, dataType = "varchar" } = options;
  const now = new Date().toISOString();
  const duckDbType = AvaDataType.toDuckDbTypeSql(dataType);
  const baseColumn = Model.make("DatasetColumn", {
    id: uuid<DatasetColumn.Id>(),
    datasetId: uuid<Dataset.Id>(),
    workspaceId: uuid<Workspace.Id>(),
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

describe("getDefaultCategoricalColumn", () => {
  it("falls back to first text column, then first other column, when counts are absent", () => {
    const textCol = _makeColumn({ name: "facility_type" });
    const numCol = _makeColumn({ name: "tier", dataType: "bigint" });

    expect(
      getDefaultCategoricalColumn({
        columns: { textColumns: [textCol], otherColumns: [numCol] },
      }),
    ).toBe(textCol);

    expect(
      getDefaultCategoricalColumn({
        columns: { textColumns: [], otherColumns: [numCol] },
      }),
    ).toBe(numCol);

    expect(
      getDefaultCategoricalColumn({
        columns: { textColumns: [], otherColumns: [] },
      }),
    ).toBeUndefined();
  });

  it("picks the lowest-cardinality text column with at least 2 distinct values", () => {
    const country = _makeColumn({ name: "country" });
    const facilityName = _makeColumn({ name: "facility_name" });
    const facilityType = _makeColumn({ name: "facility_type" });
    const district = _makeColumn({ name: "district" });
    const countsByColumnId = new Map<QueryColumn.Id, number>([
      [country.id, 1],
      [facilityName.id, 92],
      [facilityType.id, 4],
      [district.id, 8],
    ]);

    expect(
      getDefaultCategoricalColumn({
        columns: {
          textColumns: [country, facilityName, facilityType, district],
          otherColumns: [],
        },
        countsByColumnId,
      }),
    ).toBe(facilityType);
  });

  it("breaks equal-cardinality ties by original pool order", () => {
    const first = _makeColumn({ name: "first" });
    const second = _makeColumn({ name: "second" });
    const countsByColumnId = new Map<QueryColumn.Id, number>([
      [first.id, 3],
      [second.id, 3],
    ]);

    expect(
      getDefaultCategoricalColumn({
        columns: { textColumns: [first, second], otherColumns: [] },
        countsByColumnId,
      }),
    ).toBe(first);
  });

  it("falls back to distinctCount === 1 before distinctCount === 0 or unknown", () => {
    const emptyCol = _makeColumn({ name: "empty_col" });
    const constantCol = _makeColumn({ name: "country" });
    const unknownCol = _makeColumn({ name: "unknown_col" });
    const countsByColumnId = new Map<QueryColumn.Id, number>([
      [emptyCol.id, 0],
      [constantCol.id, 1],
    ]);

    expect(
      getDefaultCategoricalColumn({
        columns: {
          textColumns: [emptyCol, unknownCol, constantCol],
          otherColumns: [],
        },
        countsByColumnId,
      }),
    ).toBe(constantCol);
  });

  it("ranks otherColumns with the same tiers when textColumns is empty", () => {
    const constantFlag = _makeColumn({ name: "is_valid", dataType: "boolean" });
    const tier = _makeColumn({ name: "tier", dataType: "bigint" });
    const score = _makeColumn({ name: "score", dataType: "double" });
    const countsByColumnId = new Map<QueryColumn.Id, number>([
      [constantFlag.id, 1],
      [tier.id, 3],
      [score.id, 50],
    ]);

    expect(
      getDefaultCategoricalColumn({
        columns: { textColumns: [], otherColumns: [constantFlag, score, tier] },
        countsByColumnId,
      }),
    ).toBe(tier);
  });
});
