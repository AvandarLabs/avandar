/** Published dataset files read back from Parquet with real DuckDB rows. */
import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDuckDB, NODE_RUNTIME, VoidLogger } from "@duckdb/duckdb-wasm/blocking";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DuckDBBindings } from "@duckdb/duckdb-wasm/blocking";

const CASES_ID = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const POPULATION_ID = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
const COLUMNS = ["county", "cases", "onset", "notes"];
const ROWS_SQL = `CREATE TABLE "${CASES_ID}" AS SELECT * FROM (VALUES
  ('Alpine', 5, DATE '2024-01-10', 'a'), ('Kern', 9, DATE '2024-02-11', 'b'),
  ('Alpine', 40, DATE '2024-03-12', NULL), (NULL, 7, NULL, 'd')
) AS t(county, cases, onset, notes)`;

const QUERIES = [
  { name: "star", rawSql: `SELECT * FROM "${CASES_ID}"`, columns: COLUMNS },
  {
    name: "aliasStar",
    rawSql: `SELECT t.* FROM "${CASES_ID}" t`,
    columns: COLUMNS,
  },
  {
    name: "count",
    rawSql: `SELECT COUNT(*) AS n FROM "${CASES_ID}"`,
    columns: COLUMNS,
  },
  {
    name: "grouped",
    rawSql: `SELECT county, COUNT(*) AS n FROM "${CASES_ID}" GROUP BY county ORDER BY n DESC`,
    columns: ["county"],
  },
  {
    name: "cte",
    rawSql: `WITH base AS (SELECT county, cases FROM "${CASES_ID}") SELECT county, SUM(cases) AS total FROM base GROUP BY county`,
    columns: ["county", "cases"],
  },
  {
    name: "cteStar",
    rawSql: `WITH base AS (SELECT * FROM "${CASES_ID}") SELECT county FROM base`,
    columns: COLUMNS,
  },
  {
    name: "join",
    rawSql: `SELECT a.county, b.pop FROM "${CASES_ID}" a JOIN "${POPULATION_ID}" b ON a.county = b.name`,
    columns: ["county"],
  },
  {
    name: "windowed",
    rawSql: `SELECT county, SUM(cases) OVER (PARTITION BY county ORDER BY onset) AS running FROM "${CASES_ID}"`,
    columns: ["county", "cases", "onset"],
  },
  {
    name: "qualify",
    rawSql: `SELECT county, cases FROM "${CASES_ID}" QUALIFY row_number() OVER (PARTITION BY county ORDER BY onset DESC) = 1`,
    columns: COLUMNS,
  },
  {
    name: "months",
    rawSql: `SELECT strftime(onset, '%Y-%m') AS month, COUNT(*) AS n FROM "${CASES_ID}" GROUP BY ALL`,
    columns: COLUMNS,
  },
  {
    name: "exclude",
    rawSql: `SELECT * EXCLUDE (notes) FROM "${CASES_ID}"`,
    columns: COLUMNS,
  },
  {
    name: "upperCase",
    rawSql: `SELECT COUNTY, CASES FROM "${CASES_ID}"`,
    columns: ["county", "cases"],
  },
];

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

function _makeDashboardConfig(rawSql: string) {
  return {
    content: [
      {
        type: "DataViz",
        props: {
          id: "chart",
          nlQuery: { rawSql: rawSql, prompt: "Cases by county" },
        },
      },
    ],
  };
}

function _planCasesSlice(
  options: Readonly<{
    rawSql: string;
    slice: PublishSliceConfig.T;
  }>,
) {
  const dashboardConfig = _makeDashboardConfig(options.rawSql);
  const charts = DashboardSliceBuilder.getPublishCharts({
    dashboardConfig,
    allDatasetIds: [CASES_ID, POPULATION_ID],
  });
  const plan = planPublishDatasets({
    settings: PublishSettings.withSlice({
      settings: PublishSettings.makeEmpty(),
      datasetId: CASES_ID,
      slice: options.slice,
    }),
    datasets: [
      { id: CASES_ID, name: "Cases", availableColumns: COLUMNS },
      {
        id: POPULATION_ID,
        name: "Population",
        availableColumns: ["name", "pop"],
      },
    ].filter(({ id }) => {
      return charts.some(({ datasetIds }) => {
        return datasetIds.includes(id);
      });
    }),
    charts,
    maps: [],
    pageFilterColumns:
      DashboardSliceBuilder.getPageFilterColumns(dashboardConfig),
  });
  expect(plan.blockers).toEqual([]);
  const datasetPlan = plan.datasets.find(({ datasetId }) => {
    return datasetId === CASES_ID;
  });
  if (!datasetPlan) {
    throw new Error("The chart must have a cases dataset plan.");
  }
  return datasetPlan;
}

async function _publishAndRead(
  options: Readonly<{
    rawSql: string;
    slice: PublishSliceConfig.T;
  }>,
): Promise<{ columns: string[]; rows: unknown[][] }> {
  const datasetPlan = _planCasesSlice(options);
  const sql = DashboardSliceBuilder.buildSliceSql({
    baseSelectExpr: `SELECT * FROM "${CASES_ID}"`,
    plan: datasetPlan,
  });
  const directory = await mkdtemp(join(tmpdir(), "dashboard-slice-"));
  const file = join(directory, "published.parquet").replace(/'/gu, "''");
  try {
    return await withDuckDb(async (connection) => {
      await connection.run(ROWS_SQL);
      await connection.run(`COPY (${sql}) TO '${file}' (FORMAT PARQUET)`);
      const reader = await connection.runAndReadAll(
        `SELECT * FROM read_parquet('${file}')`,
      );
      return { columns: reader.columnNames(), rows: reader.getRowsJson() };
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

describe("slice SQL on application and native DuckDB", () => {
  let appDb: DuckDBBindings | undefined;

  beforeAll(async () => {
    const require = createRequire(import.meta.url);
    appDb = await createDuckDB({
      mvp: {
        mainModule: require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm"),
        mainWorker: require.resolve("@duckdb/duckdb-wasm/dist/duckdb-node-mvp.worker.cjs"),
      },
      eh: {
        mainModule: require.resolve("@duckdb/duckdb-wasm/dist/duckdb-eh.wasm"),
        mainWorker: require.resolve("@duckdb/duckdb-wasm/dist/duckdb-node-eh.worker.cjs"),
      },
    }, new VoidLogger(), NODE_RUNTIME);
    await appDb.instantiate();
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
        rowFilters: [{ kind: "range_date" as const, columnName: "current_date", start: "2000-01-01" }],
      },
    ])("requires a physical column for $name", async ({ columnName, rowFilters }) => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: "SELECT 42 AS secret",
        plan: { columns: [columnName], rowFilters },
      });
      await expect(runSql(sql)).rejects.toThrow(/Binder Error/u);
    });

    it("selects a physical column named after the relation alias", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: `SELECT 42 AS "_ava_slice", 'hide' AS secret`,
        plan: { columns: ["_ava_slice"], rowFilters: [] },
      });
      expect(await runSql(sql)).toEqual({ columns: ["_ava_slice"], rows: [["42"]] });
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
      { type: "BIGINT", input: "9007199254740992", expected: ["9007199254740992"] },
      { type: "BIGINT", input: "9007199254740993", expected: ["9007199254740993"] },
    ])("matches $type Values input $input by value", async ({ type, input, expected }) => {
      const values = type === "BIGINT"
        ? "(9007199254740992), (9007199254740993), (NULL)"
        : type === "INTEGER"
          ? "(42), (43), (1), (NULL)"
          : "(42), (42.49), (43), (1), (NULL)";
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: `SELECT CAST(raw_value AS ${type}) AS value FROM (VALUES ${values}) t(raw_value)`,
        plan: { columns: ["value"], rowFilters: [{ kind: "enum", columnName: "value", values: [input] }] },
      });
      const result = await runSql(`SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`);
      expect(result.rows.flat()).toEqual(expected);
    });

    it.each([
      { input: "TRUE", expected: ["true"] },
      { input: "1", expected: [] },
    ])("matches boolean Values input $input", async ({ input, expected }) => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: "SELECT * FROM (VALUES (TRUE), (FALSE), (NULL)) t(value)",
        plan: { columns: ["value"], rowFilters: [{ kind: "enum", columnName: "value", values: [input] }] },
      });
      expect((await runSql(sql)).rows.flat()).toEqual(expected);
    });

    it.each([
      { values: ["007", "O'Brien"], expected: ["007", "O'Brien"] },
      { values: ["42"], expected: ["42"] },
      { values: ["42.0"], expected: ["42.0"] },
    ])("matches text Values exactly for $values", async ({ values, expected }) => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: "SELECT * FROM (VALUES ('007'), ('7'), ('O''Brien'), ('42'), ('42.0'), (NULL)) t(value)",
        plan: { columns: ["value"], rowFilters: [{ kind: "enum", columnName: "value", values }] },
      });
      expect((await runSql(sql)).rows.flat()).toEqual(expected);
    });

    it("matches a bare day to timestamp midnight", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: "SELECT * FROM (VALUES (TIMESTAMP '2025-01-31 00:00:00'), (TIMESTAMP '2025-01-31 15:00:00')) t(value)",
        plan: { columns: ["value"], rowFilters: [{ kind: "enum", columnName: "value", values: ["2025-01-31"] }] },
      });
      expect((await runSql(`SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`)).rows).toEqual([["2025-01-31 00:00:00"]]);
    });

    it.each(["DATE", "TIMESTAMP", "TIMESTAMPTZ", "VARCHAR"])("includes the entire final day for a %s range", async (type) => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: `SELECT CAST(raw_value AS ${type}) AS value FROM (VALUES ('2025-01-31'), ('2025-01-31 15:00:00'), ('2025-02-01 00:00:00')) t(raw_value)`,
        plan: { columns: ["value"], rowFilters: [{ kind: "range_date", columnName: "value", start: "2025-01-31", end: "2025-01-31" }] },
      });
      const result = await runSql(`SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`);
      expect(result.rows).toHaveLength(2);
      expect(result.rows.every(([value]) => {
        return value?.startsWith("2025-01-31");
      })).toBe(true);
    });

    it("includes an explicit timestamp end without extending its precision", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: "SELECT * FROM (VALUES (TIMESTAMP '2025-01-31 12:00:00'), (TIMESTAMP '2025-01-31 12:00:01')) t(value)",
        plan: { columns: ["value"], rowFilters: [{ kind: "range_date", columnName: "value", end: "2025-01-31T12:00:00" }] },
      });
      expect((await runSql(`SELECT CAST(value AS VARCHAR) AS value FROM (${sql})`)).rows).toEqual([["2025-01-31 12:00:00"]]);
    });

    it("requires a valid calendar end date for a timestamp range", async () => {
      const sql = DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: "SELECT TIMESTAMP '2025-01-31 12:00:00' AS value",
        plan: { columns: ["value"], rowFilters: [{ kind: "range_date", columnName: "value", end: "2025-02-30" }] },
      });
      await expect(runSql(sql)).rejects.toThrow(/Conversion Error/u);
    });
  });
});

describe.each(QUERIES)(
  "published file for the query $name",
  ({ rawSql, columns }) => {
    it("holds exactly the chosen columns and rows", async () => {
      expect(
        await _publishAndRead({
          rawSql,
          slice: {
            mode: "custom",
            columns: ["county", "cases"],
            rowFilters: [
              { kind: "enum", columnName: "county", values: ["Alpine"] },
              {
                kind: "range_date",
                columnName: "onset",
                start: "2024-01-01",
                end: "2024-01-31",
              },
            ],
          },
        }),
      ).toEqual({ columns: ["county", "cases"], rows: [["Alpine", 5]] });
    });

    it("holds the default columns with every source row", async () => {
      const file = await _publishAndRead({
        rawSql,
        slice: PublishSliceConfig.DEFAULT,
      });
      expect(file.columns).toEqual(columns);
      const sourceRows: Array<Record<string, string | number | null>> = [
        { county: "Alpine", cases: 5, onset: "2024-01-10", notes: "a" },
        { county: "Kern", cases: 9, onset: "2024-02-11", notes: "b" },
        { county: "Alpine", cases: 40, onset: "2024-03-12", notes: null },
        { county: null, cases: 7, onset: null, notes: "d" },
      ];
      expect(file.rows).toEqual(
        sourceRows.map((row) => {
          return columns.map((column) => {
            return row[column];
          });
        }),
      );
    });
  },
);

it("publishes rows within inclusive numeric bounds", async () => {
  expect(
    await _publishAndRead({
      rawSql: `SELECT * FROM "${CASES_ID}"`,
      slice: {
        mode: "custom",
        columns: ["county", "cases"],
        rowFilters: [
          { kind: "range_number", columnName: "cases", min: 5, max: 9 },
        ],
      },
    }),
  ).toEqual({
    columns: ["county", "cases"],
    rows: [
      ["Alpine", 5],
      ["Kern", 9],
      [null, 7],
    ],
  });
});
