/** Comparing legacy result filters and converted filters on real DuckDB rows. */
import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import { applyFiltersToSql } from "$/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql";
import { GadgetSql } from "$/models/DataPage/gadgets/GadgetSql/GadgetSql";
import { applyDataPageFiltersToSql } from "@/views/DataPagesApp/DataPageFilterStateManager/applyDataPageFiltersToSql/applyDataPageFiltersToSql";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import { isSameAsFilteringResult } from "../isSameAsFilteringResult/isSameAsFilteringResult";
import type { DuckDBConnection } from "@duckdb/node-api";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FROM = `FROM "${A}"`;
const FIELDS = {
  datasets: { [A]: ["county", "cases", "id"], [B]: ["county", "beds"] },
  caseTypes: {},
};

const QUERIES = [
  { name: "plain columns", sql: `SELECT county, cases ${FROM}` },
  { name: "group by field", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY county` },
  { name: "group by position", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY 1` },
  { name: "group by another name", columnName: "place", sql: `SELECT county AS place, sum(cases) AS c ${FROM} GROUP BY place` },
  { name: "join", sql: `SELECT a.county, b.beds ${FROM} a JOIN "${B}" b ON a.county = b.county` },
  { name: "limit", sql: `SELECT county, cases ${FROM} ORDER BY id LIMIT 2` },
  { name: "window", sql: `SELECT county, row_number() OVER (ORDER BY id) AS n ${FROM}` },
  { name: "share", sql: `SELECT county, sum(cases) / sum(sum(cases)) OVER () AS share ${FROM} GROUP BY 1` },
  { name: "common table expression", sql: `WITH k AS (SELECT county, cases ${FROM}) SELECT county, cases FROM k` },
  { name: "union", sql: `SELECT county, cases ${FROM} UNION ALL SELECT county, cases ${FROM}` },
  { name: "distinct", sql: `SELECT DISTINCT county, cases ${FROM}` },
  { name: "distinct on", sql: `SELECT DISTINCT ON (county) county, cases ${FROM} ORDER BY county, id` },
  { name: "having", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY 1 HAVING sum(cases) > 3` },
  { name: "group by all", sql: `SELECT county, sum(cases) AS c ${FROM} GROUP BY ALL` },
];

const FALLBACKS = [
  { name: "two statements", sql: `SELECT 1; SELECT county, sum(cases) AS c ${FROM} GROUP BY 1` },
  { name: "parenthesized WITH", sql: `(WITH k AS (SELECT county, cases ${FROM}) SELECT county, sum(cases) AS c FROM k GROUP BY 1)` },
  { name: "schema-qualified table", sql: `SELECT county, sum(cases) AS c FROM main."${A}" GROUP BY 1` },
];

async function _seed(connection: DuckDBConnection): Promise<void> {
  await connection.run(`CREATE TABLE "${A}" AS SELECT * FROM (VALUES
    ('Alpine', 6, 1), ('Kern', 5, 2), ('Alpine', 1, 3),
    ('Kern', 5, 4), ('Mono', 3, 5), ('Kern', 2, 6), (NULL, 4, 7)
  ) t(county, cases, id)`);
  await connection.run(`CREATE TABLE "${B}" AS SELECT * FROM (VALUES
    ('Kern', 8), ('Alpine', 3), ('Mono', 7)
  ) t(county, beds)`);
}

async function _rows(connection: DuckDBConnection, sql: string): Promise<string[]> {
  const reader = await connection.runAndReadAll(sql);
  return reader.getRowsJson().map((row) => JSON.stringify(row)).sort();
}

async function _compare(connection: DuckDBConnection, sql: string, columnName: string) {
  const { earlierStatements, lastStatement } = GadgetSql.splitLastStatement(sql);
  const oldFiltered = applyDataPageFiltersToSql({
    sql: lastStatement,
    filters: [{ filterId: "county", label: "County", columnName, operator: "equals", value: "Kern" }],
  });
  const converted = applyFiltersToSql({
    sql,
    filters: [{ filterId: "county", label: "County", target: { datasetId: A, columnName: "county" }, test: { in: ["Kern"] } }],
    fields: FIELDS,
    resultColumns: [columnName],
  });
  expect(converted.status).toBe("applied");
  if (converted.status !== "applied") {
    throw new Error("Expected a filtered query");
  }
  return {
    oldRows: await _rows(connection, `${earlierStatements}${oldFiltered}`),
    newRows: await _rows(connection, converted.sql),
  };
}

describe("filter conversion on seeded rows", () => {
  it("retains rows for equivalent source predicates and detects limit, window, and share differences", async () => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      const differences: string[] = [];
      for (const { name, sql, columnName = "county" } of QUERIES) {
        const { oldRows, newRows } = await _compare(connection, sql, columnName);
        if (isSameAsFilteringResult({ sql, columnName })) {
          expect(newRows, name).toEqual(oldRows);
        } else if (!isDeepStrictEqual(oldRows, newRows)) {
          differences.push(name);
        }
      }
      console.info("Converted filter changed rows for", differences.join(", "));
      expect(differences).toEqual(expect.arrayContaining(["limit", "window", "share"]));
    });
  });

  it.each(FALLBACKS)("retains the same result-filtered rows for $name", async ({ sql }) => {
    await withDuckDb(async (connection) => {
      await _seed(connection);
      expect(GadgetSql.canFilterSourceRows(sql)).toBe(false);
      expect(isSameAsFilteringResult({ sql, columnName: "county" })).toBe(true);
      const { oldRows, newRows } = await _compare(connection, sql, "county");
      expect(oldRows).toHaveLength(1);
      expect(newRows).toEqual(oldRows);
    });
  });
});
