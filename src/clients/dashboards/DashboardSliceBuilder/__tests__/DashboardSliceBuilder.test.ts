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
    ).toBe(
      'SELECT _ava_slice."c", _ava_slice."a" FROM (SELECT * FROM "ds") AS _ava_slice',
    );
  });

  it("selects every column when the plan requests all columns", () => {
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: "all", rowFilters: [] },
      }),
    ).toBe('SELECT * FROM (SELECT * FROM "ds") AS _ava_slice');
  });

  it("names required columns again when the plan requests all columns", () => {
    const requiredOutputColumns = ["latitude", "longitude", "location_match"];

    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: "all", rowFilters: [] },
        requiredOutputColumns,
      }),
    ).toBe(
      'SELECT * EXCLUDE ("latitude", "longitude", "location_match"), "latitude", "longitude", "location_match" FROM (SELECT * FROM "ds") AS _ava_slice',
    );
  });

  it("keeps a plain star when no column is required", () => {
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: "all", rowFilters: [] },
        requiredOutputColumns: [],
      }),
    ).toBe('SELECT * FROM (SELECT * FROM "ds") AS _ava_slice');
  });

  it("deduplicates required columns in order and escapes embedded quotes", () => {
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        plan: { columns: "all", rowFilters: [] },
        requiredOutputColumns: ['Lat "deg"', "Lng", 'Lat "deg"', "Match"],
      }),
    ).toBe(
      'SELECT * EXCLUDE ("Lat ""deg""", "Lng", "Match"), "Lat ""deg""", "Lng", "Match" FROM (SELECT * FROM "ds") AS _ava_slice',
    );
  });

  it.each([
    {
      columns: ["street", "latitude"],
      expected:
        'SELECT _ava_slice."street", _ava_slice."latitude" FROM (SELECT * FROM "ds") AS _ava_slice',
    },
    {
      columns: ["street"],
      expected:
        'SELECT _ava_slice."street" FROM (SELECT * FROM "ds") AS _ava_slice',
    },
  ])(
    "projects the explicit columns $columns without adding required ones",
    ({ columns, expected }) => {
      expect(
        DashboardSliceBuilder.buildSliceSql({
          baseSelectExpr: 'SELECT * FROM "ds"',
          plan: { columns, rowFilters: [] },
          requiredOutputColumns: ["latitude", "longitude", "location_match"],
        }),
      ).toBe(expected);
    },
  );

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
    expect(sql).toContain(
      "encode(CAST(_ava_slice.\"province\" AS VARCHAR)) IN (encode('Lusaka'), encode('Copperbelt'))",
    );
    expect(sql).toContain(
      '(_ava_slice."cases" >= 5 AND _ava_slice."cases" <= 1000)',
    );
    expect(sql).toContain(
      `(_ava_slice."date" >= '2024-01-01' AND _ava_slice."date" < '2025-01-01')`,
    );
    expect(sql).toContain(") AND (");
  });

  it("quotes identifiers and string values in a filter on an unselected column", () => {
    const sql = DashboardSliceBuilder.buildSliceSql({
      baseSelectExpr: 'SELECT * FROM "ds"',
      plan: {
        columns: ['a"b'],
        rowFilters: [
          { kind: "enum", columnName: 'c"d', values: ["O'Brien", ""] },
        ],
      },
    });
    expect(sql).toContain(
      'SELECT _ava_slice."a""b" FROM (SELECT * FROM "ds") AS _ava_slice WHERE (CASE',
    );
    expect(sql).toContain('encode(CAST(_ava_slice."c""d" AS VARCHAR))');
    expect(sql).toContain("encode('O''Brien')");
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
      label: "the last four-digit calendar end date",
      filter: { kind: "range_date", columnName: "a", end: "9999-12-31" },
      predicate: "_ava_slice.\"a\" <= '9999-12-31'",
    },
    {
      label: "an explicit timestamp end",
      filter: {
        kind: "range_date",
        columnName: "a",
        end: "2025-01-31T12:30:00",
      },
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

describe("getPublishChartsFromDashboardConfig", () => {
  it("lists each known dataset once for a chart joining several datasets", () => {
    const rawSql = `SELECT a.county, b.pop FROM "${DS_A}" a JOIN "${DS_B}" b ON a.county = b.name JOIN "${DS_C}" c ON c.county = a.county JOIN "${DS_A}" d ON d.county = a.county`;
    expect(
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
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
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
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
        DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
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
    const charts = DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
      dashboardConfig: {
        content: [
          {
            type: "DataViz",
            props: { nlQuery: { rawSql: `SELECT name FROM "${DS_A}"` } },
          },
          _makeChart({
            id: "star",
            rawSql: `SELECT * FROM "${DS_B}" WHERE ref = '${DS_A}' -- ${DS_A}`,
          }),
        ],
      },
      allDatasetIds: [DS_A, DS_B],
    });
    expect(charts).toMatchObject([
      {
        blockId: "unnamed-chart-0",
        datasetIds: [DS_A],
        reads: { kind: "columns", columns: ["name"] },
      },
      { blockId: "star", datasetIds: [DS_B] },
    ]);
  });

  it("returns charts with a nonempty query", () => {
    expect(
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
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
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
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
      DashboardSliceBuilder.getPublishChartsFromDashboardConfig({
        dashboardConfig,
        allDatasetIds: [DS_A],
      }),
    ).toEqual([]);
  });
});
