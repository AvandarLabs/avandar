/** Published dataset Parquet files read back with real DuckDB rows. */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import { withDuckDb } from "../../../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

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
  const charts = DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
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
      DashboardSliceBuilder.getPageFilterColumnsFromDashboardConfig(
        dashboardConfig,
      ),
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
