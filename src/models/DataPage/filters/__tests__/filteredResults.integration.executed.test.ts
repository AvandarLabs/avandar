import { quoteSqlLiteral } from "@avandar/utils/sql";
import { describe, expect, it } from "vitest";
import {
  DATASET_A,
  DATASET_B,
  FILTERED_QUERIES,
} from "$/models/DataPage/filters/applyFiltersToSql/__tests__/filteredQueries.testUtils";
import { applyFiltersToSql } from "$/models/DataPage/filters/applyFiltersToSql/applyFiltersToSql";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type {
  AppliedFilter,
  FilterTest,
} from "$/models/DataPage/filters/AppliedFilter.types";
import type { DuckDBConnection } from "@duckdb/node-api";

const ROW_COUNT = 60;
const COUNTIES = ["Kern", "O'Brien", "100%", "a_b", "axb", undefined];
const TYPED = "33333333-3333-4333-8333-333333333333";

/** A seeded generator of whole numbers below `limit`, the same on every run. */
function _makeRandom(seed: number): (limit: number) => number {
  let state = seed;
  return (limit) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % limit;
  };
}

function _makeRows(seed: number): string {
  const random = _makeRandom(seed);
  return Array.from({ length: ROW_COUNT }, () => {
    const county = COUNTIES[random(COUNTIES.length)];
    const countySql = county === undefined ? "NULL" : quoteSqlLiteral(county);
    return `(${countySql}, ${1 + random(6)}, ${random(40)})`;
  }).join(", ");
}

/** Makes the two datasets, and a copy of each that no filter touches. */
async function _createDatasets(connection: DuckDBConnection): Promise<void> {
  await connection.run(
    `CREATE TABLE a_rows AS SELECT * FROM (VALUES ${_makeRows(7)}) t("county", "month", "cases")`,
  );
  await connection.run(
    `CREATE TABLE b_rows AS SELECT * FROM (VALUES ${_makeRows(11)}) t("county", "month", "beds")`,
  );
  await connection.run(`CREATE TABLE "${DATASET_A}" AS SELECT * FROM a_rows`);
  await connection.run(`CREATE TABLE "${DATASET_B}" AS SELECT * FROM b_rows`);
}

/** One column of each type, for values chosen as text. */
async function _createTypedDataset(
  connection: DuckDBConnection,
): Promise<void> {
  await connection.run(`
    CREATE TABLE "${TYPED}" (
      "id" INTEGER, "double" DOUBLE, "integer" INTEGER, "bigint" BIGINT,
      "text" VARCHAR, "decimal" DECIMAL(10, 2), "timestamp" TIMESTAMP,
      "date" DATE, "decimal_18_3" DECIMAL(18, 3), "decimal_18_2" DECIMAL(18, 2)
    )
  `);
  await connection.run(`
    INSERT INTO "${TYPED}" VALUES
      (1, 12.0, 12, 9007199254740992, '012', 12.50,
        '2020-12-01 00:00:00', '2020-12-01', 12.500, 12.00),
      (2, 13.0, 13, 9007199254740993, '12', 12.05,
        '2020-12-31 23:59:59', '2020-12-31', 12.050, 12.05),
      (3, NULL, NULL, NULL, 'Kern', NULL, '2021-01-01 00:00:00', '2021-01-01', NULL, NULL),
      (4, NULL, NULL, NULL, ' Kern', NULL, NULL, NULL, NULL, NULL),
      (5, NULL, NULL, NULL, ${quoteSqlLiteral("Kern\u00A0")}, NULL, NULL, NULL, NULL, NULL),
      (6, NULL, NULL, NULL, 'kern', NULL, NULL, NULL, NULL, NULL),
      (7, NULL, NULL, NULL, '100%', NULL, NULL, NULL, NULL, NULL),
      (8, NULL, NULL, NULL, '1000', NULL, NULL, NULL, NULL, NULL),
      (9, NULL, NULL, NULL, 'a_b', NULL, NULL, NULL, NULL, NULL),
      (10, NULL, NULL, NULL, 'axb', NULL, NULL, NULL, NULL, NULL),
      (11, NULL, NULL, NULL, 'O''Brien', NULL, NULL, NULL, NULL, NULL)
  `);
}

/** Runs every statement and reads the rows of the last one, as charts do. */
async function _readRows({
  connection,
  sql,
}: {
  connection: DuckDBConnection;
  sql: string;
}): Promise<unknown[][]> {
  const statements = await connection.extractStatements(sql);
  for (let index = 0; index < statements.count - 1; index += 1) {
    await (await statements.prepare(index)).run();
  }
  const last = await statements.prepare(statements.count - 1);
  return (await last.runAndReadAll()).getRowsJson() as unknown[][];
}

function _filter(
  options: Readonly<{
    datasetId: string;
    columnName: string;
    test: FilterTest;
  }>,
): AppliedFilter {
  const { datasetId, columnName, test } = options;
  return {
    filterId: "f1",
    label: columnName,
    target: { datasetId, columnName },
    test,
  };
}

const KERN = _filter({
  datasetId: DATASET_A,
  columnName: "county",
  test: { in: ["Kern"] },
});

function _applied(
  options: Readonly<{
    sql: string;
    filter: AppliedFilter;
    resultColumns?: readonly string[];
  }>,
): string {
  const { sql, filter, resultColumns } = options;
  const result = applyFiltersToSql({
    sql,
    filters: [filter],
    fields: {
      datasets: {
        [DATASET_A]: ["county", "month", "cases"],
        [DATASET_B]: ["county", "month", "beds"],
        [TYPED]: [
          "id",
          "double",
          "integer",
          "bigint",
          "text",
          "decimal",
          "timestamp",
          "date",
          "decimal_18_3",
          "decimal_18_2",
        ],
      },
      caseTypes: {},
    },
    resultColumns,
  });
  if (result.status !== "applied") {
    throw new Error("The filter was not applied");
  }
  return result.sql;
}

/** The ids of the typed rows a test on one column keeps. */
async function _keptIds({
  columnName,
  test,
}: {
  columnName: string;
  test: FilterTest;
}): Promise<number[]> {
  return await withDuckDb(async (connection) => {
    await _createTypedDataset(connection);
    const rows = await _readRows({
      connection,
      sql: _applied({
        sql: `SELECT "id" FROM "${TYPED}" ORDER BY 1`,
        filter: _filter({ datasetId: TYPED, columnName, test }),
      }),
    });
    return rows.map(([id]) => {
      return Number(id);
    });
  });
}

const KERN_ROWS = `SELECT * FROM a_rows WHERE "county" = 'Kern'`;

const CASES: ReadonlyArray<{
  name: keyof typeof FILTERED_QUERIES;
  expected: string;
  resultColumns?: string[];
}> = [
  {
    name: "grouping",
    expected: `SELECT "month", sum("cases") AS c FROM a_rows WHERE "county" = 'Kern' GROUP BY 1 ORDER BY 1`,
  },
  {
    name: "join",
    expected: `SELECT a."month", sum(b."beds") AS n FROM (${KERN_ROWS}) a LEFT JOIN b_rows b USING ("county") GROUP BY 1 ORDER BY 1`,
  },
  {
    name: "subquery",
    expected: `SELECT count(*) AS n FROM (SELECT "month", sum("cases") AS c FROM a_rows WHERE "county" = 'Kern' GROUP BY 1) t WHERE c > 10`,
  },
  {
    name: "with",
    expected: `SELECT "month", max("cases") AS c FROM a_rows WHERE "county" = 'Kern' GROUP BY 1 ORDER BY 1`,
  },
  {
    name: "shareOfTotal",
    expected: `WITH k AS (${KERN_ROWS}) SELECT "month", sum("cases") * 1.0 / (SELECT sum("cases") FROM k) AS s FROM k GROUP BY 1 ORDER BY 1`,
  },
  {
    name: "withRecursive",
    expected: `SELECT t.n, count(*) AS c FROM (VALUES (1), (2), (3)) t(n) CROSS JOIN (${KERN_ROWS}) k GROUP BY 1 ORDER BY 1`,
  },
  {
    name: "unionAll",
    expected: `SELECT "county" FROM (${KERN_ROWS}) UNION ALL SELECT "county" FROM (${KERN_ROWS}) ORDER BY 1`,
  },
  {
    name: "correlatedExists",
    expected: `SELECT count(*) AS n FROM b_rows WHERE "county" = 'Kern'`,
  },
  {
    name: "trailingSemicolon",
    expected: `SELECT count(*) AS n FROM (${KERN_ROWS})`,
  },
  {
    name: "trailingComment",
    expected: `SELECT count(*) AS n FROM (${KERN_ROWS})`,
  },
  {
    name: "leadingComment",
    expected: `SELECT count(*) AS n FROM (${KERN_ROWS})`,
  },
  {
    name: "commentsAroundInnerWith",
    expected: `SELECT count(*) AS n, (SELECT count(*) FROM (${KERN_ROWS})) AS total FROM (${KERN_ROWS})`,
  },
  {
    name: "commentBeforeRecursive",
    expected: `SELECT t.n, count(*) AS c FROM (VALUES (1), (2), (3)) t(n) CROSS JOIN (${KERN_ROWS}) k GROUP BY 1 ORDER BY 1`,
  },
  {
    name: "quotedNameAfterWith",
    expected: `SELECT count(*) AS n FROM (${KERN_ROWS})`,
  },
  {
    name: "commentAfterWith",
    expected: `SELECT count(*) AS n FROM (${KERN_ROWS})`,
  },
  {
    name: "parenthesisedWith",
    expected: `SELECT "county", count(*) AS n FROM (${KERN_ROWS}) GROUP BY 1`,
    resultColumns: ["county", "n"],
  },
  {
    name: "ownCopyOfDataset",
    expected: `SELECT "county", count(*) AS n FROM (${KERN_ROWS}) GROUP BY 1`,
    resultColumns: ["county", "n"],
  },
  {
    name: "unreadable",
    expected: `SELECT "county", count(*) AS n FROM (${KERN_ROWS}) GROUP BY 1`,
    resultColumns: ["county", "n"],
  },
  {
    name: "twoStatements",
    expected: `SELECT "county", count(*) AS n FROM (${KERN_ROWS}) GROUP BY 1`,
    resultColumns: ["county", "n"],
  },
];

describe("filtered results", () => {
  it.each(CASES)(
    "gives the rows of a hand-written query: $name",
    async ({ name, expected, resultColumns }) => {
      await withDuckDb(async (connection) => {
        await _createDatasets(connection);
        const sql = _applied({
          sql: FILTERED_QUERIES[name],
          filter: KERN,
          resultColumns,
        });
        const expectedRows = await _readRows({ connection, sql: expected });

        expect(await _readRows({ connection, sql })).toEqual(expectedRows);
        expect(expectedRows).not.toEqual(
          await _readRows({ connection, sql: FILTERED_QUERIES[name] }),
        );
      });
    },
  );

  it.each([
    ["double", ["12"], [1]],
    ["integer", ["12"], [1]],
    ["text", ["12"], [2]],
    ["decimal", ["12.5"], [1]],
    ["timestamp", ["2020-12-01"], [1]],
    ["date", ["2020-12-01"], [1]],
    ["double", ["Kern"], []],
    ["timestamp", ["Kern"], []],
    ["text", ["Kern"], [3, 4, 5]],
    ["text", ["O'Brien"], [11]],
    ["text", ["100%", "a_b"], [7, 9]],
    // Past 2^53, two whole numbers are the same DOUBLE.
    ["bigint", ["9007199254740993"], [2]],
    ["decimal_18_3", ["12.5"], [1]],
    ["decimal_18_2", ["12"], [1]],
  ])("finds in %s the values %j", async (columnName, values, ids) => {
    expect(await _keptIds({ columnName, test: { in: values } })).toEqual(ids);
  });

  it.each([
    ["100%", [7]],
    ["a_b", [9]],
    ["o'br", [11]],
  ])("finds the text %s only where it is written", async (search, ids) => {
    expect(
      await _keptIds({ columnName: "text", test: { contains: search } }),
    ).toEqual(ids);
  });

  it.each([
    ["timestamp", { to: "2020-12-31" }, [1, 2]],
    ["timestamp", { from: "2020-12-31" }, [2, 3]],
    ["date", { from: "2020-12-01", to: "2020-12-01" }, [1]],
    ["timestamp", { from: "2020-02-30", to: "2020-12-31" }, [1, 2]],
    ["timestamp", { from: "2020-12-31", to: "soon" }, [2, 3]],
  ])("keeps whole days of a %s between %j", async (columnName, range, ids) => {
    expect(await _keptIds({ columnName, test: range })).toEqual(ids);
  });
});
