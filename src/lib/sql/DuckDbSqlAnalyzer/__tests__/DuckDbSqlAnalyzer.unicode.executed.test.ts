/**
 * Runs unquoted Unicode names and non-breaking spaces through real DuckDB and
 * the analyzer, so the analyzer splits words where DuckDB splits them.
 */

import { describe, expect, it } from "vitest";
import { DuckDbSqlAnalyzer } from "@/lib/sql/DuckDbSqlAnalyzer/DuckDbSqlAnalyzer";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";

const DATASET_ID = "22222222-2222-4222-8222-222222222222";

const CREATE_DATASET_SQL = `CREATE TABLE "${DATASET_ID}" AS
  SELECT 7 AS id, 'crème' AS "café", '東京' AS "城市"`;

type NamedResult = {
  columnNames: string[];
  rows: unknown[][];
};

async function _runOverDataset(sql: string): Promise<NamedResult> {
  return await withDuckDb(async (connection) => {
    await connection.run(CREATE_DATASET_SQL);
    const reader = await connection.runAndReadAll(sql);
    return { columnNames: reader.columnNames(), rows: reader.getRows() };
  });
}

describe("DuckDbSqlAnalyzer Unicode names, executed", () => {
  it.each([
    [
      "an accented column",
      `SELECT café FROM "${DATASET_ID}"`,
      { columnNames: ["café"], rows: [["crème"]] },
    ],
    [
      "a CJK column",
      `SELECT 城市 FROM "${DATASET_ID}"`,
      { columnNames: ["城市"], rows: [["東京"]] },
    ],
    [
      "an accented alias",
      `SELECT id AS année FROM "${DATASET_ID}"`,
      { columnNames: ["année"], rows: [[7]] },
    ],
    [
      "non-breaking spaces between words",
      `SELECT\u00a0id\u00a0AS\u00a0année\u00a0FROM\u00a0"${DATASET_ID}"`,
      { columnNames: ["année"], rows: [[7]] },
    ],
    [
      "a non-breaking space after a block comment",
      `SELECT /* café */ id\u00a0AS année FROM "${DATASET_ID}"`,
      { columnNames: ["année"], rows: [[7]] },
    ],
  ])("runs and reads %s", async (_description, sql, expected) => {
    expect(await _runOverDataset(sql)).toEqual(expected);
    expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
      kind: "read",
      relations: [{ kind: "dataset", id: DATASET_ID }],
      internalTableNames: [],
    });
  });

  it("reads a non-breaking space between words as whitespace", async () => {
    const sql = "SELECT\u00a01\u00a0AS\u00a0x";

    expect(await _runOverDataset(sql)).toEqual({
      columnNames: ["x"],
      rows: [[1]],
    });
    expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
      kind: "read",
      relations: [],
      internalTableNames: [],
    });
  });

  it.each([
    [
      "after a quote in a block comment",
      "SELECT /* it's */ 1\u00a0AS\u00a0x",
      "\u00a0AS\u00a0x",
    ],
    [
      "after dashes in a block comment",
      "SELECT /* a -- b */ 1\u00a0AS\u00a0x",
      "\u00a0AS\u00a0x",
    ],
    [
      "after a dollar tag in a block comment",
      "SELECT /* $a$ */ 1\u00a0AS\u00a0x",
      "\u00a0AS\u00a0x",
    ],
    [
      "after a name with a dollar sign",
      "SELECT 1 AS price$\u00a0 ",
      "price$\u00a0",
    ],
    ["at the end of the statement", "SELECT 1 AS x\u00a0", "x\u00a0"],
  ])(
    "refuses a non-breaking space DuckDB reads as part of a name %s",
    async (_description, sql, columnName) => {
      expect((await _runOverDataset(sql)).columnNames).toEqual([columnName]);
      expect(DuckDbSqlAnalyzer.getDuckDbSqlAnalysisFromSql(sql)).toEqual({
        kind: "unsafe",
        reason: "unsupported-syntax",
        datasetIds: [],
      });
    },
  );
});
