import { DuckDBInstance } from "@duckdb/node-api";
import { describe, expect, it } from "vitest";
import { DataQuestion } from "../DataQuestion.ts";

const A = "11111111-1111-4111-8111-111111111111";

describe("DataQuestion SQL in DuckDB", () => {
  it("returns the expected aggregates, ordering and dates", async () => {
    const instance = await DuckDBInstance.create(":memory:");
    const connection = await instance.connect();
    try {
      await connection.run(`CREATE VIEW "${A}" AS SELECT * FROM (VALUES (DATE '2024-01-02', 'a', 'x', 2), (DATE '2024-01-03', 'a', 'y', 3), (DATE '2024-02-01', 'b', 'x', 5), (NULL, 'c', 'x', 5)) t(d, g, s, v)`);
      const checks = [
        [{ datasetId: A, show: { type: "every_row" } }, `SELECT * FROM "${A}"`],
        [{ datasetId: A, show: { type: "rows" } }, `SELECT count(*) AS rows FROM "${A}"`],
        ...(["sum", "avg", "min", "max"] as const).map((type) => [{ datasetId: A, show: { type, columnName: "v" }, by: { columnName: "g" }, splitBy: "s", order: "largest" }, `SELECT g, s, ${type}(v) AS v FROM "${A}" GROUP BY g, s ORDER BY sum(${type}(v)) OVER (PARTITION BY g) DESC NULLS LAST, g, s`]),
        ...(["day", "week", "month", "quarter", "year"] as const).map((every) => [{ datasetId: A, show: { type: "rows" }, by: { columnName: "d", every }, splitBy: "s", order: "smallest" }, `SELECT CAST(date_trunc('${every}', d) AS DATE) AS d, s, count(*) AS rows FROM "${A}" WHERE d IS NOT NULL GROUP BY 1, 2 ORDER BY 1, 2`]),
        [{ datasetId: A, show: { type: "rows" }, by: { columnName: "g" }, order: "smallest" }, `SELECT g, count(*) AS rows FROM "${A}" GROUP BY g ORDER BY 2 ASC NULLS LAST, 1`],
        [{ datasetId: A, show: { type: "rows" }, by: { columnName: "g" }, order: "name" }, `SELECT g, count(*) AS rows FROM "${A}" GROUP BY g ORDER BY 1`],
      ] as const;
      for (const show of [{ type: "rows" } as const, ...(["sum", "avg", "min", "max"] as const).map((type) => ({ type, columnName: "v" }))]) {
        for (const by of [undefined, { columnName: "g" }, ...(["day", "week", "month", "quarter", "year"] as const).map((every) => ({ columnName: "d", every }))]) {
          for (const splitBy of [undefined, "s"]) {
            for (const order of [undefined, "name", "largest", "smallest"] as const) {
              const question = { datasetId: A, show, by, splitBy, order };
              const group = by ? ("every" in by ? `CAST(date_trunc('${by.every}', d) AS DATE)` : "g") : undefined;
              const fields = [group && `${group} AS ${by?.columnName}`, splitBy, `${show.type === "rows" ? "count(*)" : `${show.type}(v)`} AS ${show.type === "rows" ? "rows" : "v"}`].filter(Boolean);
              const groups = [group, splitBy].filter(Boolean);
              const where = by && "every" in by ? " WHERE d IS NOT NULL" : "";
              const grouped = groups.length ? ` GROUP BY ${groups.join(", ")}` : "";
              const direction = order === "largest" ? "DESC" : "ASC";
              const value = show.type === "rows" ? "count(*)" : `${show.type}(v)`;
              const size = group && splitBy ? `sum(${value}) OVER (PARTITION BY ${group})` : value;
              const ordering = !groups.length ? "" : by && "every" in by || !order || order === "name" ? ` ORDER BY ${groups.join(", ")}` : ` ORDER BY ${size} ${direction} NULLS LAST, ${groups.join(", ")}`;
              const expectedSql = `SELECT ${fields.join(", ")} FROM "${A}"${where}${grouped}${ordering}`;
              const actual = await connection.runAndReadAll(DataQuestion.toSql(question));
              const expected = await connection.runAndReadAll(expectedSql);
              expect(actual.getRows()).toEqual(expected.getRows());
            }
          }
        }
      }
      for (const [question, expectedSql] of checks) {
        const actual = await connection.runAndReadAll(DataQuestion.toSql(question as DataQuestion.T));
        const expected = await connection.runAndReadAll(expectedSql as string);
        expect(actual.getRows()).toEqual(expected.getRows());
      }
    } finally {
      connection.closeSync();
      instance.closeSync();
    }
  });
});
