import { describe, expect, it } from "vitest";
import { DashboardSliceBuilder } from "@/clients/dashboards/DashboardSliceBuilder/DashboardSliceBuilder";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

const DS_A = "00000000-0000-4000-8000-000000000001" as Dataset.Id;
const DS_B = "00000000-0000-4000-8000-000000000002" as Dataset.Id;

describe("buildSliceSql", () => {
  it("projects queried columns by default and ignores unknown ones", () => {
    const sql = DashboardSliceBuilder.buildSliceSql({
      baseSelectExpr: 'SELECT * FROM "ds"',
      sliceConfig: { mode: "queried" },
      availableColumns: ["a", "b", "c"],
      queriedColumns: ["a", "c", "ghost"],
      treatAsAllColumns: false,
    });
    expect(sql).toBe('SELECT "a", "c" FROM (SELECT * FROM "ds") AS _ava_slice');
  });

  it("falls back to SELECT * when queried column list is empty", () => {
    const sql = DashboardSliceBuilder.buildSliceSql({
      baseSelectExpr: 'SELECT * FROM "ds"',
      sliceConfig: { mode: "queried" },
      availableColumns: ["a"],
      queriedColumns: [],
      treatAsAllColumns: false,
    });
    expect(sql).toBe('SELECT * FROM (SELECT * FROM "ds") AS _ava_slice');
  });

  it("treats SELECT * referenced datasets as all-columns regardless of slice", () => {
    const sql = DashboardSliceBuilder.buildSliceSql({
      baseSelectExpr: 'SELECT * FROM "ds"',
      sliceConfig: {
        mode: "custom",
        columns: ["a"],
        rowFilters: [],
      },
      availableColumns: ["a", "b"],
      queriedColumns: [],
      treatAsAllColumns: true,
    });
    expect(sql).toBe('SELECT * FROM (SELECT * FROM "ds") AS _ava_slice');
  });

  it("composes enum, number range and date range row filters", () => {
    const sql = DashboardSliceBuilder.buildSliceSql({
      baseSelectExpr: 'SELECT * FROM "ds"',
      sliceConfig: {
        mode: "custom",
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
      availableColumns: ["province", "cases", "date"],
      queriedColumns: ["province"],
      treatAsAllColumns: false,
    });
    expect(sql).toContain("\"province\" IN ('Lusaka', 'Copperbelt')");
    expect(sql).toContain('"cases" >= 5 AND "cases" <= 1000');
    expect(sql).toContain(`"date" >= '2024-01-01' AND "date" <= '2024-12-31'`);
  });

  it("skips row filters whose column does not exist on the dataset", () => {
    const sql = DashboardSliceBuilder.buildSliceSql({
      baseSelectExpr: 'SELECT * FROM "ds"',
      sliceConfig: {
        mode: "custom",
        columns: ["a"],
        rowFilters: [{ kind: "enum", columnName: "ghost", values: ["x"] }],
      },
      availableColumns: ["a"],
      queriedColumns: [],
      treatAsAllColumns: false,
    });
    expect(sql).not.toContain("WHERE");
  });

  it("enforces requiredOutputColumns on star projections via EXCLUDE and explicit re-selection", () => {
    const required = ["latitude", "longitude", "location_match"];
    const expectedStar =
      'SELECT * EXCLUDE ("latitude", "longitude", "location_match"), "latitude", "longitude", "location_match" FROM (SELECT * FROM "ds") AS _ava_slice';

    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        sliceConfig: { mode: "all_columns" },
        availableColumns: ["street", ...required],
        queriedColumns: [],
        treatAsAllColumns: false,
        requiredOutputColumns: required,
      }),
    ).toBe(expectedStar);

    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        sliceConfig: { mode: "custom", columns: ["street"], rowFilters: [] },
        availableColumns: ["street", ...required],
        queriedColumns: [],
        treatAsAllColumns: true,
        requiredOutputColumns: required,
      }),
    ).toBe(expectedStar);

    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        sliceConfig: { mode: "queried" },
        availableColumns: ["street", ...required],
        queriedColumns: [],
        treatAsAllColumns: false,
        requiredOutputColumns: required,
      }),
    ).toBe(expectedStar);

    // Deduplicates while preserving order and escaping embedded quotes.
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        sliceConfig: { mode: "all_columns" },
        availableColumns: ["street", 'Lat "deg"', "Lng", "Match"],
        queriedColumns: [],
        treatAsAllColumns: false,
        requiredOutputColumns: ['Lat "deg"', "Lng", 'Lat "deg"', "Match"],
      }),
    ).toBe(
      'SELECT * EXCLUDE ("Lat ""deg""", "Lng", "Match"), "Lat ""deg""", "Lng", "Match" FROM (SELECT * FROM "ds") AS _ava_slice',
    );

    // Narrowed explicit column projections stay untouched.
    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        sliceConfig: { mode: "queried" },
        availableColumns: ["street", ...required],
        queriedColumns: ["street", "latitude"],
        treatAsAllColumns: false,
        requiredOutputColumns: required,
      }),
    ).toBe(
      'SELECT "street", "latitude" FROM (SELECT * FROM "ds") AS _ava_slice',
    );

    expect(
      DashboardSliceBuilder.buildSliceSql({
        baseSelectExpr: 'SELECT * FROM "ds"',
        sliceConfig: { mode: "custom", columns: ["street"], rowFilters: [] },
        availableColumns: ["street", ...required],
        queriedColumns: [],
        treatAsAllColumns: false,
        requiredOutputColumns: required,
      }),
    ).toBe('SELECT "street" FROM (SELECT * FROM "ds") AS _ava_slice');
  });
});

describe("extractReferencedColumns", () => {
  it("collects column references from DataViz SQL and FilterPBlock targets", () => {
    const config = {
      root: { props: {} },
      content: [
        {
          type: "DataViz",
          props: {
            nlQuery: {
              prompt: "",
              rawSql: `SELECT province, COUNT(*) AS n FROM "${DS_A}" GROUP BY province`,
            },
          },
        },
        {
          type: "Filter",
          props: {
            filterId: "f1",
            label: "Province",
            columnName: "province",
          },
        },
      ],
    };

    const { perDataset, unparseable } =
      DashboardSliceBuilder.extractReferencedColumns({
        dashboardConfig: config,
        allDatasetIds: [DS_A, DS_B],
      });
    expect(unparseable.has(DS_A)).toBe(false);
    expect(perDataset[DS_A]?.has("province")).toBe(true);
    // FilterPBlock targets propagate to every dataset (conservative).
    expect(perDataset[DS_B]?.has("province")).toBe(true);
  });

  it("marks SELECT * queries as unparseable so all columns get published", () => {
    const config = {
      root: { props: {} },
      content: [
        {
          type: "DataViz",
          props: {
            nlQuery: {
              prompt: "",
              rawSql: `SELECT * FROM "${DS_A}"`,
            },
          },
        },
      ],
    };
    const { unparseable } = DashboardSliceBuilder.extractReferencedColumns({
      dashboardConfig: config,
      allDatasetIds: [DS_A],
    });
    expect(unparseable.has(DS_A)).toBe(true);
  });
});

describe("readDashboardPublishConfig / writeDashboardPublishConfig", () => {
  it("round-trips through the dashboard config blob", () => {
    const original = { root: { props: {} }, content: [] };
    const publishConfig = {
      slices: { [DS_A]: { mode: "queried" as const } },
    };
    const written = DashboardSliceBuilder.writeDashboardPublishConfig({
      dashboardConfig: original,
      publishConfig,
    });
    expect(DashboardSliceBuilder.readDashboardPublishConfig(written)).toEqual(
      publishConfig,
    );
  });

  it("returns an empty slices map when nothing is persisted", () => {
    expect(DashboardSliceBuilder.readDashboardPublishConfig({})).toEqual({
      slices: {},
    });
    expect(DashboardSliceBuilder.readDashboardPublishConfig(null)).toEqual({
      slices: {},
    });
  });
});
