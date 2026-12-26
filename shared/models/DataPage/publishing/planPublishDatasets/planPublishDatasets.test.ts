import { describe, expect, it } from "vitest";
import { planPublishDatasets } from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.ts";
import type { AvaMap } from "$/models/AvaMap/AvaMap.ts";
import type {
  PublishChart,
  PublishDatasetsPlan,
  PublishMap,
} from "$/models/DataPage/publishing/planPublishDatasets/planPublishDatasets.types.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";
import type { Dataset } from "$/models/datasets/Dataset/Dataset.ts";

const CASES = {
  id: "a1b2c3d4-e5f6-4711-8abc-def012345678" as Dataset.Id,
  name: "Cases",
  availableColumns: ["county", "cases", "onset", "notes"],
};
const POPULATION = {
  id: "b1b2c3d4-e5f6-4711-8abc-def012345678" as Dataset.Id,
  name: "Population",
  availableColumns: ["fips", "pop"],
};
const CASES_REF = { datasetId: CASES.id, datasetName: "Cases" };
const POPULATION_REF = { datasetId: POPULATION.id, datasetName: "Population" };
const EVERY_COLUMN = { kind: "publishes_every_column", ...CASES_REF };

function _custom(
  columns: string[],
  rowFilters: PublishSliceConfig.RowFilter[] = [],
): PublishSliceConfig.T {
  return { mode: "custom", columns, rowFilters };
}

function _filter(columnName: string): PublishSliceConfig.RowFilter {
  return { kind: "enum", columnName, values: ["x"] };
}

/** A chart that names columns, unless `reads` says otherwise. */
function _chart(
  reads: readonly string[] | PublishChart["reads"],
  options: { datasetIds?: Dataset.Id[]; aliases?: string[] } = {},
): PublishChart {
  return {
    blockId: "chart-1",
    name: "Cases by county",
    datasetIds: options.datasetIds ?? [CASES.id],
    reads:
      "kind" in reads
        ? reads
        : { kind: "columns", columns: reads, aliases: options.aliases ?? [] },
  };
}

function _map(
  columnNames: readonly string[] | "unknown",
  datasetRef = CASES_REF,
): PublishMap {
  return {
    mapId: "c1b2c3d4-e5f6-4711-8abc-def012345678" as AvaMap.Id,
    name: "Clinics map",
    reads: [{ ...datasetRef, columnNames }],
  };
}

function _plan(options: {
  slice?: PublishSliceConfig.T;
  slices?: Record<Dataset.Id, PublishSliceConfig.T>;
  charts?: PublishChart[];
  datasets?: Array<typeof CASES>;
  maps?: PublishMap[];
  pageFilterColumns?: string[];
}): PublishDatasetsPlan {
  return planPublishDatasets({
    settings: {
      version: 1,
      slices:
        options.slices ?? (options.slice ? { [CASES.id]: options.slice } : {}),
    },
    datasets: options.datasets ?? [CASES],
    charts: options.charts ?? [_chart(["county"])],
    maps: options.maps ?? [],
    pageFilterColumns: options.pageFilterColumns ?? [],
  });
}

describe("planPublishDatasets, columns and rows the author chose", () => {
  it("a chart that reads every column receives only the chosen ones", () => {
    expect(
      _plan({ slice: _custom(["county"]), charts: [_chart({ kind: "all" })] }),
    ).toEqual({
      datasets: [
        {
          datasetId: CASES.id,
          columns: ["county"],
          rowFilters: [],
          usedBy: ["chart-1"],
        },
      ],
      blockers: [],
      warnings: [
        {
          kind: "held_back_columns",
          blockId: "chart-1",
          chartName: "Cases by county",
          ...CASES_REF,
          columnNames: ["cases", "onset", "notes"],
        },
      ],
    });
  });

  it.each([
    ["a chosen column", _custom(["county", "gone"]), ["gone"]],
    ["a filtered column", _custom(["county"], [_filter("gone")]), ["gone"]],
    ["both, named once", _custom(["gone"], [_filter("gone")]), ["gone"]],
  ])(
    "publishing stops when %s no longer exists",
    (_name, slice, columnNames) => {
      expect(_plan({ slice }).blockers).toEqual([
        { kind: "missing_columns", ...CASES_REF, columnNames },
      ]);
    },
  );

  it("a column chosen twice, spelled differently, is published once", () => {
    const plan = _plan({ slice: _custom(["County", "county"]) });

    expect(plan.datasets[0]?.columns).toEqual(["county"]);
  });

  it("publishing stops when no column is chosen", () => {
    expect(_plan({ slice: _custom([]) }).blockers).toEqual([
      { kind: "no_columns_selected", ...CASES_REF },
    ]);
  });

  it.each<[string, PublishSliceConfig.RowFilter]>([
    ["an empty list", { kind: "enum", columnName: "county", values: [] }],
    ["an empty value", { kind: "enum", columnName: "county", values: [""] }],
    ["a number without bounds", { kind: "range_number", columnName: "county" }],
    [
      "a bound that is not a number",
      { kind: "range_number", columnName: "county", min: Number.NaN },
    ],
    ["dates without bounds", { kind: "range_date", columnName: "county" }],
  ])("publishing stops for a row filter with %s", (_name, rowFilter) => {
    expect(_plan({ slice: _custom(["county"], [rowFilter]) }).blockers).toEqual(
      [{ kind: "incomplete_row_filter", ...CASES_REF, columnName: "county" }],
    );
  });

  it("a row filter can use a column that is not published", () => {
    const plan = _plan({ slice: _custom(["county"], [_filter("CASES")]) });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]).toMatchObject({
      columns: ["county"],
      rowFilters: [_filter("cases")],
    });
  });

  it("names the chart that uses a column held back", () => {
    expect(
      _plan({
        slice: _custom(["county"]),
        charts: [_chart(["county", "CASES"])],
      }).warnings,
    ).toEqual([
      {
        kind: "held_back_columns",
        blockId: "chart-1",
        chartName: "Cases by county",
        ...CASES_REF,
        columnNames: ["cases"],
      },
    ]);
  });

  it("names a chart whose columns cannot be checked", () => {
    expect(
      _plan({
        slice: _custom(["county"]),
        charts: [_chart({ kind: "unknown" })],
      }).warnings,
    ).toMatchObject([{ kind: "held_back_columns", columnNames: "unknown" }]);
  });

  it("matches columns without regard to case, in the dataset's spelling", () => {
    const plan = _plan({
      slice: _custom(["County"]),
      charts: [_chart(["COUNTY"])],
    });

    expect(plan.datasets[0]?.columns).toEqual(["county"]);
    expect(plan.warnings).toEqual([]);
  });
});

describe("planPublishDatasets, nothing chosen", () => {
  it("publishes the columns charts and page filters read", () => {
    const plan = _plan({ pageFilterColumns: ["onset"] });

    expect(plan.datasets[0]?.columns).toEqual(["county", "onset"]);
    expect(plan.warnings).toEqual([]);
  });

  it.each([
    {
      name: "the query",
      columns: ["county", "CASES", "onset", "notes"],
      pageFilterColumns: [],
    },
    {
      name: "the query and page filters",
      columns: ["county", "cases"],
      pageFilterColumns: ["county", "ONSET", "notes"],
    },
    {
      name: "page filters",
      columns: [],
      pageFilterColumns: ["county", "cases", "onset", "notes"],
    },
  ])("warns when $name names every available column", ({ columns, pageFilterColumns }) => {
    const plan = _plan({ charts: [_chart(columns)], pageFilterColumns });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county", "cases", "onset", "notes"]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it("warns for an explicit queried choice that names every column", () => {
    const plan = _plan({
      slice: { mode: "queried" },
      charts: [_chart(["county", "cases", "onset", "notes"])],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county", "cases", "onset", "notes"]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it.each<[string, PublishSliceConfig.T, readonly string[] | "all"]>([
    [
      "custom columns",
      _custom(["county", "cases", "onset", "notes"]),
      ["county", "cases", "onset", "notes"],
    ],
    ["all columns", { mode: "all_columns" }, "all"],
  ])("has no all-column warning for an explicit %s choice", (_name, slice, columns) => {
    const plan = _plan({
      slice,
      charts: [_chart(["county", "cases", "onset", "notes"])],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(columns);
    expect(plan.warnings).toEqual([]);
  });

  it("keeps row filters when every column is explicitly chosen", () => {
    const plan = _plan({
      slice: _custom(["county", "cases", "onset", "notes"], [_filter("county")]),
      charts: [_chart(["county", "cases", "onset", "notes"])],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]).toMatchObject({
      columns: ["county", "cases", "onset", "notes"],
      rowFilters: [_filter("county")],
    });
    expect(plan.warnings).toEqual([]);
  });

  it.each([
    ["selects every column", _chart({ kind: "all" })],
    ["cannot be read", _chart({ kind: "unknown" })],
    ["only counts rows", _chart(["n"], { aliases: ["n"] })],
  ])("publishes and names every column when a chart %s", (_name, chart) => {
    const plan = _plan({ charts: [chart] });

    expect(plan.datasets[0]?.columns).toBe("all");
    expect(plan.blockers).toEqual([]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it("publishing stops when a chart reads only columns that are gone", () => {
    const plan = _plan({ charts: [_chart(["old"])] });

    expect(plan.blockers).toEqual([
      {
        kind: "missing_chart_columns",
        ...CASES_REF,
        chartNames: ["Cases by county"],
      },
    ]);
    expect(plan.warnings).toEqual([]);
  });

  it("publishing stops for one broken chart beside a chart that works", () => {
    const plan = _plan({
      charts: [
        _chart(["county"]),
        { ..._chart(["old"]), blockId: "chart-2", name: "Old chart" },
      ],
      pageFilterColumns: ["onset"],
    });

    expect(plan.blockers).toEqual([
      {
        kind: "missing_chart_columns",
        ...CASES_REF,
        chartNames: ["Old chart"],
      },
    ]);
  });

  it.each([
    ["all", _chart({ kind: "all" })],
    ["unknown", _chart({ kind: "unknown" })],
  ])("publishing stops for missing chart columns beside %s reads", (_kind, chart) => {
    const plan = _plan({
      charts: [
        chart,
        { ..._chart(["missing"]), blockId: "chart-2", name: "Missing columns" },
      ],
      pageFilterColumns: CASES.availableColumns,
    });

    expect(plan.blockers).toEqual([
      {
        kind: "missing_chart_columns",
        ...CASES_REF,
        chartNames: ["Missing columns"],
      },
    ]);
    expect(plan.warnings).toEqual([]);
  });

  it("publishes a chart that still has some of its columns", () => {
    const plan = _plan({ charts: [_chart(["county", "old"])] });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
  });

  it.each([
    ["county", "county"],
    ["COUNTY", "County"],
  ])("publishes a physical %s read also named as alias %s", (columnName, alias) => {
    const plan = _plan({
      charts: [_chart([columnName, "other_missing"], { aliases: [alias] })],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
    expect(plan.warnings).toEqual([]);
  });

  it("finds physical reads with aliases in joined datasets", () => {
    const plan = _plan({
      datasets: [CASES, POPULATION],
      charts: [
        _chart(["pop", "other_missing"], {
          datasetIds: [CASES.id, POPULATION.id],
          aliases: ["pop"],
        }),
      ],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets.map(({ columns }) => columns)).toEqual(["all", ["pop"]]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it("publishes physical reads beside distinct result aliases", () => {
    const plan = _plan({
      charts: [_chart(["county", "place"], { aliases: ["place"] })],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
    expect(plan.warnings).toEqual([]);
  });

  it("publishing stops when only nonalias reads are missing", () => {
    expect(
      _plan({ charts: [_chart(["missing", "n"], { aliases: ["n"] })] }).blockers,
    ).toEqual([
      {
        kind: "missing_chart_columns",
        ...CASES_REF,
        chartNames: ["Cases by county"],
      },
    ]);
  });

  it("finds a column of a joined dataset in that dataset", () => {
    const plan = _plan({
      datasets: [CASES, POPULATION],
      charts: [_chart(["pop"], { datasetIds: [CASES.id, POPULATION.id] })],
    });

    expect(plan.blockers).toEqual([]);
    expect(
      plan.datasets.map(({ columns }) => {
        return columns;
      }),
    ).toEqual(["all", ["pop"]]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it("publishes a whole dataset without messages when that was chosen", () => {
    const plan = _plan({
      slice: { mode: "all_columns" },
      charts: [_chart({ kind: "all" })],
    });

    expect(plan.datasets[0]?.columns).toBe("all");
    expect(plan.blockers).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });
});

describe("planPublishDatasets, maps", () => {
  it("publishing stops when a map reads a dataset with a row filter", () => {
    expect(
      _plan({
        slice: _custom(["county"], [_filter("county")]),
        maps: [_map(["county"])],
      }).blockers,
    ).toEqual([
      {
        kind: "map_shows_held_back_data",
        reason: "rows",
        mapName: "Clinics map",
        ...CASES_REF,
      },
    ]);
  });

  it("publishing stops when a map shows a column that was not chosen", () => {
    expect(
      _plan({ slice: _custom(["county"]), maps: [_map(["county", "notes"])] })
        .blockers,
    ).toEqual([
      {
        kind: "map_shows_held_back_data",
        reason: "columns",
        columnNames: ["notes"],
        mapName: "Clinics map",
        ...CASES_REF,
      },
    ]);
  });

  it("publishing stops when nobody can list what a map reads", () => {
    expect(
      _plan({ slice: _custom(["county"]), maps: [_map("unknown")] }).blockers,
    ).toMatchObject([{ kind: "map_shows_held_back_data", reason: "unknown" }]);
  });

  it("checks a dataset that only a map reads, and plans no file for it", () => {
    const plan = _plan({
      slices: { [POPULATION.id]: _custom(["fips"]) },
      maps: [_map(["pop"], POPULATION_REF)],
    });

    expect(plan.blockers).toMatchObject([
      { kind: "map_shows_held_back_data", datasetName: "Population" },
    ]);
    expect(
      plan.datasets.map(({ datasetId }) => {
        return datasetId;
      }),
    ).toEqual([CASES.id]);
  });

  it.each<[string, PublishSliceConfig.T | undefined]>([
    ["only chosen columns", _custom(["County", "cases"])],
    ["a dataset with nothing chosen", undefined],
    ["a dataset published whole", { mode: "all_columns" }],
  ])("a map that reads %s is published", (_name, slice) => {
    expect(_plan({ slice, maps: [_map(["county", "cases"])] }).blockers).toEqual(
      [],
    );
  });
});
