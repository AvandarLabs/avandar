/** Values filters on application and native DuckDB engines. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import {
  buildSingleValueSliceSql,
  createApplicationDuckDb,
  runApplicationSliceSql,
  runNativeSliceSql,
} from "./DashboardSliceBuilder.executed.helpers";
import type { SqlRows } from "./DashboardSliceBuilder.executed.helpers";
import type { DuckDBBindings } from "@duckdb/duckdb-wasm/blocking";

type NumericValuesCase = {
  expression: string;
  projection: string;
  expected: string;
  matching: string[];
  excluded: string[];
};

const NUMERIC_CASES: NumericValuesCase[] = [
  {
    expression: "100000008::FLOAT",
    projection: "CAST(value AS HUGEINT)::VARCHAR",
    expected: "100000008",
    matching: ["100000008", "100000008.0"],
    excluded: ["100000010", "100000010.0"],
  },
  {
    expression: "(-100000008)::FLOAT",
    projection: "CAST(value AS HUGEINT)::VARCHAR",
    expected: "-100000008",
    matching: ["-100000008"],
    excluded: ["-100000010"],
  },
  {
    expression: "1152921504606846976::DOUBLE",
    projection: "CAST(value AS HUGEINT)::VARCHAR",
    expected: "1152921504606846976",
    matching: ["1152921504606846976", "1152921504606846976.0"],
    excluded: ["1152921504606847000", "1.152921504606847e+18"],
  },
  {
    expression: "pow(2::DOUBLE, 150)",
    projection: "CAST(value = pow(2::DOUBLE, 150) AS VARCHAR)",
    expected: "true",
    matching: ["1427247692705959881058285969449495136382746624"],
    excluded: ["1427247692705960000000000000000000000000000000"],
  },
  {
    expression: "(-170141183460469231731687303715884105728.0)::DOUBLE",
    projection: "CAST(value = -pow(2::DOUBLE, 127) AS VARCHAR)",
    expected: "true",
    matching: ["-170141183460469231731687303715884105728"],
    excluded: ["-170141183460469230000000000000000000000"],
  },
  {
    expression: "42.49::FLOAT",
    projection: "CAST(value AS VARCHAR)",
    expected: "42.49",
    matching: ["42.49", "42.490"],
    excluded: ["42.4900001"],
  },
  {
    expression: "42.49::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "42.49",
    matching: ["42.49", "42.490"],
    excluded: ["42.4900000000000001"],
  },
  {
    expression: "0.5::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "0.5",
    matching: [".5"],
    excluded: [],
  },
  {
    expression: "0.00001::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "1e-05",
    matching: ["1e-5"],
    excluded: [],
  },
  {
    expression: "1e-323::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "1e-323",
    matching: ["1e-323"],
    excluded: [],
  },
  {
    expression: "42::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "42.0",
    matching: ["42", "42.00"],
    excluded: ["42.49"],
  },
  {
    expression: "'nan'::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "nan",
    matching: ["nan"],
    excluded: [],
  },
  {
    expression: "'inf'::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "inf",
    matching: ["inf"],
    excluded: [],
  },
  {
    expression: "'-inf'::DOUBLE",
    projection: "CAST(value AS VARCHAR)",
    expected: "-inf",
    matching: ["-inf"],
    excluded: [],
  },
  {
    expression: "9007199254740992::BIGINT",
    projection: "CAST(value AS VARCHAR)",
    expected: "9007199254740992",
    matching: ["9007199254740992"],
    excluded: ["9007199254740993"],
  },
  {
    expression: "42.49::DECIMAL(10,2)",
    projection: "CAST(value AS VARCHAR)",
    expected: "42.49",
    matching: ["42.49"],
    excluded: ["42.494"],
  },
];

describe("Values on application and native DuckDB", () => {
  let appDb: DuckDBBindings | undefined;
  beforeAll(async () => {
    appDb = await createApplicationDuckDb();
  });
  afterAll(() => {
    appDb?.reset();
  });
  describe.each([
    { engine: "native", runSql: runNativeSliceSql },
    {
      engine: "application",
      runSql: async (sql: string): Promise<SqlRows> => {
        return runApplicationSliceSql({ appDb, sql });
      },
    },
  ])("$engine engine", ({ runSql }) => {
    it.each(
      NUMERIC_CASES.flatMap(
        ({ expression, projection, expected, matching, excluded }) => {
          return [
            ...matching.map((input) => {
              return { expression, projection, input, expected: [expected] };
            }),
            ...excluded.map((input) => {
              return { expression, projection, input, expected: [] };
            }),
          ];
        },
      ),
    )(
      "matches $expression Values input $input exactly",
      async ({ expression, projection, input, expected }) => {
        const sql = buildSingleValueSliceSql({
          baseSelectExpr: `SELECT ${expression} AS value`,
          rowFilter: { kind: "enum", columnName: "value", values: [input] },
        });
        const result = await runSql(
          `SELECT ${projection} AS value FROM (${sql})`,
        );
        expect(result.rows.flat()).toEqual(expected);
      },
    );

    it.each([
      {
        collation: "NOCASE",
        source: "('Open'), ('OPEN'), ('open'), ('Closed')",
        input: "Open",
      },
      { collation: "NOACCENT", source: "('cafe'), ('café')", input: "cafe" },
    ])(
      "matches $collation text Values byte-for-byte",
      async ({ collation, source, input }) => {
        const sql = buildSingleValueSliceSql({
          baseSelectExpr: `SELECT status COLLATE ${collation} AS value FROM (VALUES ${source}) t(status)`,
          rowFilter: { kind: "enum", columnName: "value", values: [input] },
        });
        expect((await runSql(sql)).rows.flat()).toEqual([input]);
      },
    );

    it.each([
      { expression: "'007'", input: "007", expected: ["007"] },
      { expression: "'007'", input: "7", expected: [] },
      { expression: "'O''Brien'", input: "O'Brien", expected: ["O'Brien"] },
      { expression: "TRUE", input: "True", expected: ["true"] },
      { expression: "TRUE", input: " true ", expected: ["true"] },
      {
        expression: "'00000000-0000-4000-8000-000000000001'::UUID",
        input: "00000000-0000-4000-8000-000000000001",
        expected: ["00000000-0000-4000-8000-000000000001"],
      },
      { expression: "'abc'::BLOB", input: "abc", expected: ["abc"] },
      { expression: "{'a': 1}", input: "{'a': 1}", expected: ["{'a': 1}"] },
      { expression: "MAP {'a': 1}", input: "{a=1}", expected: ["{a=1}"] },
      { expression: "INTERVAL '1 day'", input: "1 day", expected: ["1 day"] },
      { expression: "[1]::INTEGER[]", input: "[1]", expected: ["[1]"] },
      {
        expression: "'Open'::ENUM('Open', 'Closed')",
        input: "Open",
        expected: ["Open"],
      },
    ])(
      "matches $expression Values input $input by type",
      async ({ expression, input, expected }) => {
        const sql = buildSingleValueSliceSql({
          baseSelectExpr: `SELECT ${expression} AS value`,
          rowFilter: { kind: "enum", columnName: "value", values: [input] },
        });
        expect(
          (
            await runSql(`SELECT CAST(value AS VARCHAR) FROM (${sql})`)
          ).rows.flat(),
        ).toEqual(expected);
      },
    );
  });
});

describe("Values in published Parquet files", () => {
  it.each([
    {
      source: "SELECT 100000008::FLOAT AS value",
      input: "100000008",
      projection: "CAST(value AS HUGEINT)::VARCHAR",
      expected: [["100000008"]],
    },
    {
      source: "SELECT 100000008::FLOAT AS value",
      input: "100000010",
      projection: "CAST(value AS HUGEINT)::VARCHAR",
      expected: [],
    },
    {
      source:
        "SELECT status COLLATE NOCASE AS value FROM (VALUES ('Open'), ('OPEN'), ('open')) t(status)",
      input: "Open",
      projection: "value",
      expected: [["Open"]],
    },
  ])(
    "writes exact rows for $source and Values input $input",
    async ({ source, input, projection, expected }) => {
      const directory = await mkdtemp(join(tmpdir(), "slice-values-"));
      const file = join(directory, "published.parquet").replace(/'/gu, "''");
      const sql = buildSingleValueSliceSql({
        baseSelectExpr: source,
        rowFilter: { kind: "enum", columnName: "value", values: [input] },
      });
      try {
        const result = await withDuckDb(async (connection) => {
          await connection.run(`COPY (${sql}) TO '${file}' (FORMAT PARQUET)`);
          return connection.runAndReadAll(
            `SELECT ${projection} FROM read_parquet('${file}')`,
          );
        });
        expect(result.getRows()).toEqual(expected);
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    },
  );
});
