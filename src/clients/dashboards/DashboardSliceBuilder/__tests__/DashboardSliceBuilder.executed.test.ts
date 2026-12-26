/** Slice SQL behavior on application and native DuckDB engines. */
import { createRequire } from "node:module";
import {
  createDuckDB,
  NODE_RUNTIME,
  VoidLogger,
} from "@duckdb/duckdb-wasm/blocking";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { DuckDBBindings } from "@duckdb/duckdb-wasm/blocking";

type SqlRows = { columns: string[]; rows: string[][] };

async function _runNativeSql(sql: string): Promise<SqlRows> {
  return withDuckDb(async (connection) => {
    const result = await connection.runAndReadAll(sql);
    return {
      columns: result.columnNames(),
      rows: result.getRows().map((row) => {
        return row.map(String);
      }),
    };
  });
}

describe("slice SQL on application and native DuckDB", () => {
  let appDb: DuckDBBindings | undefined;

  beforeAll(async () => {
    const require = createRequire(import.meta.url);
    appDb = await createDuckDB(
      {
        mvp: {
          mainModule:
            require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm"),
          mainWorker:
            require.resolve("@duckdb/duckdb-wasm/dist/duckdb-node-mvp.worker.cjs"),
        },
        eh: {
          mainModule:
            require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"),
          mainWorker:
            require.resolve("@duckdb/duckdb-wasm/dist/duckdb-node-eh.worker.cjs"),
        },
      },
      new VoidLogger(),
      NODE_RUNTIME,
    );
    await appDb.instantiate(() => {});
  });

  afterAll(() => {
    appDb?.reset();
  });

  describe.each([
    { engine: "native", runSql: _runNativeSql },
    {
      engine: "application",
      runSql: async (sql: string): Promise<SqlRows> => {
        if (appDb === undefined) {
          throw new Error("The application database must be initialized.");
        }
        const connection = appDb.connect();
        try {
          const result = connection.query(sql);
          return {
            columns: result.schema.fields.map(({ name }) => {
              return name;
            }),
            rows: result.toArray().map((row) => {
              return Object.values(row.toJSON()).map(String);
            }),
          };
        } finally {
          connection.close();
        }
      },
    },
  ])("$engine engine", ({ runSql }) => {
    it.each([
      { name: "the relation alias", columnName: "_ava_slice", rowFilters: [] },
      {
        name: "a SQL date expression",
        columnName: "secret",
        rowFilters: [
          {
            kind: "range_date" as const,
            columnName: "current_date",
            start: "2000-01-01",
          },
        ],
      },
    ])(
      "requires a physical column for $name",
      async ({ columnName, rowFilters }) => {
        const sql = DashboardSliceBuilder.buildSliceSql({
          baseSelectExpr: "SELECT 42 AS secret",
          plan: { columns: [columnName], rowFilters },
        });
        await expect(runSql(sql)).rejects.toThrow(/Binder Error/u);
      },
    );

    it("selects a physical column named after the relation alias", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: `SELECT 42 AS "_ava_slice", 'hide' AS secret`,
        plan: { columns: ["_ava_slice"], rowFilters: [] },
      });
      expect(await runSql(sql)).toEqual({
        columns: ["_ava_slice"],
        rows: [["42"]],
      });
    });

    it.each([
      { type: "INTEGER", input: "42", expected: ["42"] },
      { type: "INTEGER", input: "42.0", expected: ["42"] },
      { type: "INTEGER", input: "42.00", expected: ["42"] },
      { type: "INTEGER", input: "42.49", expected: [] },
      { type: "INTEGER", input: "42.5", expected: [] },
      { type: "INTEGER", input: "0.98", expected: [] },
      { type: "INTEGER", input: "word", expected: [] },
      { type: "DOUBLE", input: "42", expected: ["42.0"] },
      { type: "DOUBLE", input: "42.0", expected: ["42.0"] },
      { type: "DOUBLE", input: "42.49", expected: ["42.49"] },
      { type: "DECIMAL(10,2)", input: "42", expected: ["42.00"] },
      { type: "DECIMAL(10,2)", input: "42.494", expected: [] },
      {
        type: "BIGINT",
        input: "9007199254740992",
        expected: ["9007199254740992"],
      },
      {
        type: "BIGINT",
        input: "9007199254740993",
        expected: ["9007199254740993"],
      },
    ])(
      "matches $type Values input $input by value",
      async ({ type, input, expected }) => {
        const values =
          type === "BIGINT"
            ? "(9007199254740992), (9007199254740993), (NULL)"
            : type === "INTEGER"
              ? "(42), (43), (1), (NULL)"
              : "(42), (42.49), (43), (1), (NULL)";
        const sql = DashboardSliceBuilder.buildSliceSql({
          baseSelectExpr: `SELECT CAST(raw_value AS ${type}) AS value FROM (VALUES ${values}) t(raw_value)`,
          plan: {
            columns: ["value"],
            rowFilters: [
              { kind: "enum", columnName: "value", values: [input] },
            ],
          },
        });
        const result = await runSql(
          `SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`,
        );
        expect(result.rows.flat()).toEqual(expected);
      },
    );

    it.each([
      { input: "TRUE", expected: ["true"] },
      { input: "1", expected: [] },
    ])("matches boolean Values input $input", async ({ input, expected }) => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr:
          "SELECT * FROM (VALUES (TRUE), (FALSE), (NULL)) t(value)",
        plan: {
          columns: ["value"],
          rowFilters: [{ kind: "enum", columnName: "value", values: [input] }],
        },
      });
      expect((await runSql(sql)).rows.flat()).toEqual(expected);
    });

    it.each([
      { values: ["007", "O'Brien"], expected: ["007", "O'Brien"] },
      { values: ["42"], expected: ["42"] },
      { values: ["42.0"], expected: ["42.0"] },
    ])(
      "matches text Values exactly for $values",
      async ({ values, expected }) => {
        const sql = DashboardSliceBuilder.buildSliceSql({
          baseSelectExpr:
            "SELECT * FROM (VALUES ('007'), ('7'), ('O''Brien'), ('42'), ('42.0'), (NULL)) t(value)",
          plan: {
            columns: ["value"],
            rowFilters: [{ kind: "enum", columnName: "value", values }],
          },
        });
        expect((await runSql(sql)).rows.flat()).toEqual(expected);
      },
    );

    it("matches a bare day to timestamp midnight", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr:
          "SELECT * FROM (VALUES (TIMESTAMP '2025-01-31 00:00:00'), (TIMESTAMP '2025-01-31 15:00:00')) t(value)",
        plan: {
          columns: ["value"],
          rowFilters: [
            { kind: "enum", columnName: "value", values: ["2025-01-31"] },
          ],
        },
      });
      expect(
        (await runSql(`SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`))
          .rows,
      ).toEqual([["2025-01-31 00:00:00"]]);
    });

    it.each(["DATE", "TIMESTAMP", "TIMESTAMPTZ", "VARCHAR"])(
      "includes the entire final day for a %s range",
      async (type) => {
        const sql = DashboardSliceBuilder.buildSliceSql({
          baseSelectExpr: `SELECT CAST(raw_value AS ${type}) AS value FROM (VALUES ('2025-01-31'), ('2025-01-31 15:00:00'), ('2025-02-01 00:00:00')) t(raw_value)`,
          plan: {
            columns: ["value"],
            rowFilters: [
              {
                kind: "range_date",
                columnName: "value",
                start: "2025-01-31",
                end: "2025-01-31",
              },
            ],
          },
        });
        const result = await runSql(
          `SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`,
        );
        expect(result.rows).toHaveLength(2);
        expect(
          result.rows.every(([value]) => {
            return value?.startsWith("2025-01-31");
          }),
        ).toBe(true);
      },
    );

    it("includes an explicit timestamp end without extending its precision", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr:
          "SELECT * FROM (VALUES (TIMESTAMP '2025-01-31 12:00:00'), (TIMESTAMP '2025-01-31 12:00:01')) t(value)",
        plan: {
          columns: ["value"],
          rowFilters: [
            {
              kind: "range_date",
              columnName: "value",
              end: "2025-01-31T12:00:00",
            },
          ],
        },
      });
      expect(
        (await runSql(`SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`))
          .rows,
      ).toEqual([["2025-01-31 12:00:00"]]);
    });

    it("requires a valid calendar end date for a timestamp range", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: "SELECT TIMESTAMP '2025-01-31 12:00:00' AS value",
        plan: {
          columns: ["value"],
          rowFilters: [
            { kind: "range_date", columnName: "value", end: "2025-02-30" },
          ],
        },
      });
      await expect(runSql(sql)).rejects.toThrow(/Conversion Error/u);
    });
  });
});
