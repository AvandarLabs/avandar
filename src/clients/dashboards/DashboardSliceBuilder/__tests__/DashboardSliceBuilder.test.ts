/** Chart reads, page filter columns, and SQL for published dataset files. */
import { describe, expect, it } from "vitest";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig";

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
