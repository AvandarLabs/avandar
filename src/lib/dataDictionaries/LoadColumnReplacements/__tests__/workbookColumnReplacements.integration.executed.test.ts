import { Model } from "@avandar/models";
import { makeObjectFromEntries } from "@avandar/utils";
import { expect, it } from "vitest";
import { getParquetProjectionClauses } from "@/clients/DuckDbClient/duckDbSqlText";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import {
  COLUMNS_QUERY_KEY,
  bindingsGetAllMock,
  columnsGetAllMock,
  physicalBulkGetMock,
  physicalGetMock,
  DATASET_ID,
  GENDER,
  makeBinding,
} from "./loadColumnReplacements.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const { LoadColumnReplacements } = await import("../LoadColumnReplacements");

const OTHER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
const PHYSICAL = {
  column_name: "__proto__",
  column_type: "BIGINT" as const,
  key: null,
  null: "YES" as const,
  default: null,
  extra: null,
};
const CURRENT = Model.make("DatasetColumn", {
  ...GENDER,
  originalName: "__proto__",
  name: "New",
  detectedDataType: "VARCHAR" as const,
});
const OTHER = Model.make("DatasetColumn", {
  ...GENDER,
  datasetId: OTHER_ID,
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as DatasetColumn.Id,
});

it("queries the fresh saved workbook alias and cast alongside a loose relation after lookup failures", async () => {
  const stale = Model.make("DatasetColumn", { ...CURRENT, name: "Old" });
  const ids = [DATASET_ID, OTHER_ID];
  AvaQueryClient.setQueryData(COLUMNS_QUERY_KEY, [stale]);
  AvaQueryClient.setQueryData(
    ["DatasetColumnClient", "getAll", { where: { dataset_id: { in: ids } } }],
    [stale, OTHER],
  );
  bindingsGetAllMock.mockResolvedValue([
    makeBinding({ datasetId: OTHER_ID, datasetColumnId: OTHER.id }),
  ]);
  await LoadColumnReplacements.loadSavedXlsxProjection({
    datasetId: DATASET_ID,
    columns: [CURRENT],
    physicalColumns: [PHYSICAL],
  });
  columnsGetAllMock.mockRejectedValue(new Error("catalog unavailable"));
  physicalBulkGetMock.mockRejectedValue(new Error("batch unavailable"));
  physicalGetMock.mockImplementation(async (id: Dataset.Id) => {
    return id === DATASET_ID ? { xlsxPhysicalColumns: [PHYSICAL] } : undefined;
  });
  const loaded = await LoadColumnReplacements.loadColumnReplacements(ids);
  const clauses = makeObjectFromEntries(
    ids.map((id) => {
      return [
        id,
        getParquetProjectionClauses(
          makeObjectFromEntries(
            (loaded.replacementsByDatasetId[id] ?? []).map((replacement) => {
              return [replacement.originalName, replacement];
            }),
          ),
        ),
      ] as const;
    }),
  );
  await withDuckDb(async (connection) => {
    await connection.run(
      'CREATE TABLE physical AS SELECT 42::BIGINT AS "__proto__"',
    );
    await connection.run(
      `CREATE VIEW workbook AS SELECT * ${clauses[DATASET_ID]!.excludeClause}${clauses[DATASET_ID]!.replaceClause} FROM physical`,
    );
    await connection.run("CREATE TABLE other_physical AS SELECT 7 AS GENDER");
    await connection.run(
      `CREATE VIEW other AS SELECT * ${clauses[OTHER_ID]!.excludeClause}${clauses[OTHER_ID]!.replaceClause} FROM other_physical`,
    );
    expect(
      (
        await connection.runAndReadAll(
          'SELECT "New", typeof("New"), GENDER FROM workbook CROSS JOIN other',
        )
      ).getRows(),
    ).toEqual([["42", "VARCHAR", "7"]]);
  });
});
