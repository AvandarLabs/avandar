/** Chart reads, page filter columns, and SQL for published dataset files. */
import { describe, expect, it } from "vitest";
import { getQueryReads } from "$/models/DataPage/publishing/getQueryReads/getQueryReads";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DS_A = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const DS_B = "00000000-0000-4000-8000-000000000002" as Dataset.Id;
const DS_C = "00000000-0000-4000-8000-000000000003" as Dataset.Id;

function _makeChart(
  options: Readonly<{
    id: string;
    rawSql?: unknown;
    prompt?: unknown;
  }>,
): unknown {
  return {
    type: "DataViz",
    props: {
      id: options.id,
      nlQuery: { rawSql: options.rawSql, prompt: options.prompt },
    },
  };
}

describe("buildSliceSql", () => {
  it("projects the planned columns in order", () => {
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: ' SELECT * FROM "ds"; \n',
        plan: { columns: ["c", "a"], rowFilters: [] },
      }),
    ).toBe('SELECT _ava_slice."c", _ava_slice."a" FROM (SELECT * FROM "ds") AS _ava_slice');
  });

  it("selects every column when the plan requests all columns", () => {
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: "all", rowFilters: [] },
      }),
    ).toBe('SELECT * FROM (SELECT * FROM "ds") AS _ava_slice');
  });

  it("refuses to build a query without columns", () => {
    expect(() => {
      return DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: [], rowFilters: [] },
      });
    }).toThrow("No columns to publish");
  });

  it("composes enum, number range and date range row filters", () => {
    const sql = DashboardSliceBuilder.buildSliceSql({
      baseSelectExpr: 'SELECT * FROM "ds"',
      plan: {
        columns: ["province", "cases", "date"],
        rowFilters: [
          {
            kind: "enum",
            columnName: "province",
            values: ["Lusaka", "Copperbelt"],
          },
          { kind: "range_number", columnName: "cases", min: 5, max: 1000 },
          {
            kind: "range_date",
            columnName: "date",
            start: "2024-01-01",
            end: "2024-12-31",
          },
        ],
      },
    });
    expect(sql).toContain("CAST(_ava_slice.\"province\" AS VARCHAR) IN ('Lusaka', 'Copperbelt')");
    expect(sql).toContain('(_ava_slice."cases" >= 5 AND _ava_slice."cases" <= 1000)');
    expect(sql).toContain(
      `(_ava_slice."date" >= '2024-01-01' AND _ava_slice."date" < '2025-01-01')`,
    );
    expect(sql).toContain(") AND (");
  });

  it("quotes identifiers and string values in a filter on an unselected column", () => {
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: {
          columns: ['a"b'],
          rowFilters: [
            { kind: "enum", columnName: 'c"d', values: ["O'Brien", ""] },
          ],
        },
      }),
    ).toContain(
      'SELECT _ava_slice."a""b" FROM (SELECT * FROM "ds") AS _ava_slice WHERE (CASE WHEN typeof(_ava_slice."c""d") = \'VARCHAR\' THEN CAST(_ava_slice."c""d" AS VARCHAR) IN (\'O\'\'Brien\')',
    );
  });

  it.each<{ label: string; filter: PublishSliceConfig.RowFilter }>([
    {
      label: "an empty enum",
      filter: { kind: "enum", columnName: "a", values: [] },
    },
    {
      label: "an enum of empty strings",
      filter: { kind: "enum", columnName: "a", values: [""] },
    },
    {
      label: "a number range without bounds",
      filter: { kind: "range_number", columnName: "a" },
    },
    {
      label: "a number range without finite bounds",
      filter: {
        kind: "range_number",
        columnName: "a",
        min: NaN,
        max: Infinity,
      },
    },
    {
      label: "a date range without bounds",
      filter: { kind: "range_date", columnName: "a", start: "", end: "" },
    },
  ])("refuses to build a query from $label", ({ filter }) => {
    expect(() => {
      return DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: "all", rowFilters: [filter] },
      });
    }).toThrow('The filter on "a" has no value.');
  });

  it.each<{
    label: string;
    filter: PublishSliceConfig.RowFilter;
    predicate: string;
  }>([
    {
      label: "a lower number bound of zero",
      filter: { kind: "range_number", columnName: "a", min: 0 },
      predicate: '_ava_slice."a" >= 0',
    },
    {
      label: "an upper number bound",
      filter: { kind: "range_number", columnName: "a", max: 5 },
      predicate: '_ava_slice."a" <= 5',
    },
    {
      label: "a start date",
      filter: { kind: "range_date", columnName: "a", start: "2024-01-01" },
      predicate: "_ava_slice.\"a\" >= '2024-01-01'",
    },
    {
      label: "an end date",
      filter: { kind: "range_date", columnName: "a", end: "2024-12-31" },
      predicate: "_ava_slice.\"a\" < '2025-01-01'",
    },
    {
      label: "a leap-day end date",
      filter: { kind: "range_date", columnName: "a", end: "2024-02-29" },
      predicate: "_ava_slice.\"a\" < '2024-03-01'",
    },
    {
      label: "an explicit timestamp end",
      filter: { kind: "range_date", columnName: "a", end: "2025-01-31T12:30:00" },
      predicate: "_ava_slice.\"a\" <= '2025-01-31T12:30:00'",
    },
    {
      label: "an invalid calendar end date",
      filter: { kind: "range_date", columnName: "a", end: "2025-02-30" },
      predicate: "_ava_slice.\"a\" <= '2025-02-30'",
    },
  ])("applies $label to an all-column plan", ({ filter, predicate }) => {
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: "all", rowFilters: [filter] },
      }),
    ).toBe(
      `SELECT * FROM (SELECT * FROM "ds") AS _ava_slice WHERE (${predicate})`,
    );
  });
});

describe("getPublishCharts", () => {
  it("lists each known dataset once for a chart joining several datasets", () => {
    const rawSql = `SELECT a.county, b.pop FROM "${DS_A}" a JOIN "${DS_B}" b ON a.county = b.name JOIN "${DS_C}" c ON c.county = a.county JOIN "${DS_A}" d ON d.county = a.county`;
    expect(
      DashboardSliceBuilder.getPublishCharts({
        dashboardConfig: {
          content: [
            _makeChart({
              id: "joined",
              rawSql,
              prompt: "Population by county",
            }),
          ],
        },
        allDatasetIds: [DS_A, DS_B],
      }),
    ).toEqual([
      {
        blockId: "joined",
        name: "Population by county",
        datasetIds: [DS_A, DS_B],
        reads: {
          kind: "columns",
          columns: ["county", "pop", "name"],
          aliases: [],
        },
      },
    ]);
  });

  it.each([
    `SELECT * FROM "${DS_A}"`,
    `SELECT COUNT(*) AS n FROM "${DS_A}"`,
    `SELECT county, COUNT(*) AS n FROM "${DS_A}" GROUP BY county ORDER BY n`,
    `SELECT * EXCLUDE (notes) FROM "${DS_A}"`,
  ])("returns the query reads for %s", (rawSql) => {
    expect(
      DashboardSliceBuilder.getPublishCharts({
        dashboardConfig: {
          content: [_makeChart({ id: "chart", rawSql: ` \n${rawSql}\n ` })],
        },
        allDatasetIds: [DS_A],
      }),
    ).toEqual([
      {
        blockId: "chart",
        name: undefined,
        datasetIds: [DS_A],
        reads: getQueryReads(rawSql),
      },
    ]);
  });

  it.each(["", " \n ", undefined, 7])(
    "returns an unnamed chart when its question is %j",
    (prompt) => {
      expect(
        DashboardSliceBuilder.getPublishCharts({
          dashboardConfig: {
            content: [
              _makeChart({
                id: "chart",
                rawSql: `SELECT county FROM "${DS_A}"`,
                prompt,
              }),
            ],
          },
          allDatasetIds: [DS_A],
        }),
      ).toEqual([
        {
          blockId: "chart",
          name: undefined,
          datasetIds: [DS_A],
          reads: { kind: "columns", columns: ["county"], aliases: [] },
        },
      ]);
    },
  );

  it("associates charts only with datasets read by their queries", () => {
    const charts = DashboardSliceBuilder.getPublishCharts({
      dashboardConfig: { content: [
        { type: "DataViz", props: { nlQuery: { rawSql: `SELECT name FROM "${DS_A}"` } } },
        _makeChart({ id: "star", rawSql: `SELECT * FROM "${DS_B}" WHERE ref = '${DS_A}' -- ${DS_A}` }),
      ] },
      allDatasetIds: [DS_A, DS_B],
    });
    expect(charts).toMatchObject([
      { blockId: "unnamed-chart-0", datasetIds: [DS_A], reads: { kind: "columns", columns: ["name"] } },
      { blockId: "star", datasetIds: [DS_B] },
    ]);
  });

  it("returns charts with a nonempty query", () => {
    expect(
      DashboardSliceBuilder.getPublishCharts({
        dashboardConfig: {
          content: [
            _makeChart({ id: "empty", rawSql: " \n " }),
            _makeChart({ id: "missing" }),
            _makeChart({ id: "number", rawSql: 3 }),
            { type: "DataViz", props: { id: "invalid", nlQuery: null } },
            {
              type: "DataViz",
              props: { nlQuery: { rawSql: `SELECT * FROM "${DS_A}"` } },
            },
            _makeChart({ id: "valid", rawSql: `SELECT county FROM "${DS_A}"` }),
          ],
        },
        allDatasetIds: [DS_A],
      }).map(({ blockId }) => {
        return blockId;
      }),
    ).toEqual(["unnamed-chart-0", "valid"]);
  });

  it("finds charts inside Cards, Sections and zones in page order", () => {
    const rawSql = `SELECT county FROM "${DS_A}"`;
    expect(
      DashboardSliceBuilder.getPublishCharts({
        dashboardConfig: {
          content: [
            {
              type: "Section",
              props: {
                content: [
                  _makeChart({ id: "section", rawSql }),
                  {
                    type: "Card",
                    props: { content: [_makeChart({ id: "card", rawSql })] },
                  },
                ],
              },
            },
          ],
          zones: { "legacy:content": [_makeChart({ id: "zone", rawSql })] },
        },
        allDatasetIds: [DS_A],
      }).map(({ blockId }) => {
        return blockId;
      }),
    ).toEqual(["section", "card", "zone"]);
  });

  it.each([
    null,
    undefined,
    {},
    { content: [{ type: "DataViz", props: null }] },
  ])("returns no charts from an empty config %j", (dashboardConfig) => {
    expect(
      DashboardSliceBuilder.getPublishCharts({
        dashboardConfig,
        allDatasetIds: [DS_A],
      }),
    ).toEqual([]);
  });
});

describe("getPageFilterColumns", () => {
  it("reads Filter block column names in nested content and zones", () => {
    expect(
      DashboardSliceBuilder.getPageFilterColumns({
        root: { props: {} },
        content: [
          {
            type: "Filter",
            props: {
              filterId: "county",
              label: "County",
              columnName: "County",
              mode: "select_single",
              optionsRaw: "Alpine,Kern",
              defaultValue: "",
            },
          },
          {
            type: "Section",
            props: {
              content: [
                {
                  type: "Card",
                  props: {
                    content: [
                      { type: "Filter", props: { columnName: "onset" } },
                    ],
                  },
                },
              ],
            },
          },
        ],
        zones: {
          "legacy:content": [
            { type: "Filter", props: { columnName: "cases" } },
          ],
        },
      }),
    ).toEqual(["County", "onset", "cases"]);
  });

  it("reads only nonempty string column names from Filter blocks", () => {
    expect(
      DashboardSliceBuilder.getPageFilterColumns({
        content: [
          { type: "Filter", props: { columnName: "" } },
          { type: "Filter", props: { columnName: 4 } },
          { type: "Filter", props: {} },
          { type: "Filter", props: null },
          { type: "Text", props: { columnName: "notes" } },
          {
            type: "DataViz",
            props: {
              globalFilterTargets: {
                county: { kind: "columnName", columnName: "chart_county" },
              },
            },
          },
          { type: "Filter", props: { columnName: "county" } },
        ],
      }),
    ).toEqual(["county"]);
  });

  it.each([null, undefined, {}])(
    "returns no page filter columns for an empty config %j",
    (dashboardConfig) => {
      expect(
        DashboardSliceBuilder.getPageFilterColumns(dashboardConfig),
      ).toEqual([]);
    },
  );
});
