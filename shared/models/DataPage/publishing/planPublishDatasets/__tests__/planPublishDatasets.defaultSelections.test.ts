import { describe, expect, it } from "vitest";
import {
  CASES,
  POPULATION,
  CASES_REF,
  EVERY_COLUMN,
  makeCustomSlice,
  makeRowFilter,
  makePublishChart,
  makeDatasetPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/__tests__/planPublishDatasetsTestHelpers.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";

describe("planPublishDatasets, nothing chosen", () => {
  it("publishes the columns charts and page filters read", () => {
    const plan = makeDatasetPlan({ pageFilterColumns: ["onset"] });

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
  ])(
    "warns when $name names every available column",
    ({ columns, pageFilterColumns }) => {
      const plan = makeDatasetPlan({
        charts: [makePublishChart({ reads: columns })],
        pageFilterColumns,
      });

      expect(plan.blockers).toEqual([]);
      expect(plan.datasets[0]?.columns).toEqual([
        "county",
        "cases",
        "onset",
        "notes",
      ]);
      expect(plan.warnings).toEqual([EVERY_COLUMN]);
    },
  );

  it("warns for an explicit queried choice that names every column", () => {
    const plan = makeDatasetPlan({
      slice: { mode: "queried" },
      charts: [
        makePublishChart({ reads: ["county", "cases", "onset", "notes"] }),
      ],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual([
      "county",
      "cases",
      "onset",
      "notes",
    ]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it.each<[string, PublishSliceConfig.T, readonly string[] | "all"]>([
    [
      "custom columns",
      makeCustomSlice({ columns: ["county", "cases", "onset", "notes"] }),
      ["county", "cases", "onset", "notes"],
    ],
    ["all columns", { mode: "all_columns" }, "all"],
  ])(
    "has no all-column warning for an explicit %s choice",
    (_name, slice, columns) => {
      const plan = makeDatasetPlan({
        slice,
        charts: [
          makePublishChart({ reads: ["county", "cases", "onset", "notes"] }),
        ],
      });

      expect(plan.blockers).toEqual([]);
      expect(plan.datasets[0]?.columns).toEqual(columns);
      expect(plan.warnings).toEqual([]);
    },
  );

  it("keeps row filters when every column is explicitly chosen", () => {
    const plan = makeDatasetPlan({
      slice: makeCustomSlice({
        columns: ["county", "cases", "onset", "notes"],
        rowFilters: [makeRowFilter("county")],
      }),
      charts: [
        makePublishChart({ reads: ["county", "cases", "onset", "notes"] }),
      ],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]).toMatchObject({
      columns: ["county", "cases", "onset", "notes"],
      rowFilters: [makeRowFilter("county")],
    });
    expect(plan.warnings).toEqual([]);
  });

  it.each([
    ["selects every column", makePublishChart({ reads: { kind: "all" } })],
    ["cannot be read", makePublishChart({ reads: { kind: "unknown" } })],
    [
      "only counts rows",
      makePublishChart({ reads: ["n"], ...{ aliases: ["n"] } }),
    ],
  ])("publishes and names every column when a chart %s", (_name, chart) => {
    const plan = makeDatasetPlan({ charts: [chart] });

    expect(plan.datasets[0]?.columns).toBe("all");
    expect(plan.blockers).toEqual([]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it("publishing stops when a chart reads only columns that are gone", () => {
    const plan = makeDatasetPlan({
      charts: [makePublishChart({ reads: ["old"] })],
    });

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
    const plan = makeDatasetPlan({
      charts: [
        makePublishChart({ reads: ["county"] }),
        {
          ...makePublishChart({ reads: ["old"] }),
          blockId: "chart-2",
          name: "Old chart",
        },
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
    ["all", makePublishChart({ reads: { kind: "all" } })],
    ["unknown", makePublishChart({ reads: { kind: "unknown" } })],
  ])(
    "publishing stops for missing chart columns beside %s reads",
    (_kind, chart) => {
      const plan = makeDatasetPlan({
        charts: [
          chart,
          {
            ...makePublishChart({ reads: ["missing"] }),
            blockId: "chart-2",
            name: "Missing columns",
          },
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
    },
  );

  it("publishes a chart that still has some of its columns", () => {
    const plan = makeDatasetPlan({
      charts: [makePublishChart({ reads: ["county", "old"] })],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
  });

  it.each([
    ["county", "county"],
    ["COUNTY", "County"],
  ])(
    "publishes a physical %s read also named as alias %s",
    (columnName, alias) => {
      const plan = makeDatasetPlan({
        charts: [
          makePublishChart({
            reads: [columnName, "other_missing"],
            ...{ aliases: [alias] },
          }),
        ],
      });

      expect(plan.blockers).toEqual([]);
      expect(plan.datasets[0]?.columns).toEqual(["county"]);
      expect(plan.warnings).toEqual([]);
    },
  );

  it("finds physical reads with aliases in joined datasets", () => {
    const plan = makeDatasetPlan({
      datasets: [CASES, POPULATION],
      charts: [
        makePublishChart({
          reads: ["pop", "other_missing"],
          ...{
            datasetIds: [CASES.id, POPULATION.id],
            aliases: ["pop"],
          },
        }),
      ],
    });

    expect(plan.blockers).toEqual([]);
    expect(
      plan.datasets.map(({ columns }) => {
        return columns;
      }),
    ).toEqual(["all", ["pop"]]);
    expect(plan.warnings).toEqual([EVERY_COLUMN]);
  });

  it("publishes physical reads beside distinct result aliases", () => {
    const plan = makeDatasetPlan({
      charts: [
        makePublishChart({
          reads: ["county", "place"],
          ...{ aliases: ["place"] },
        }),
      ],
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]?.columns).toEqual(["county"]);
    expect(plan.warnings).toEqual([]);
  });

  it("publishing stops when only nonalias reads are missing", () => {
    expect(
      makeDatasetPlan({
        charts: [
          makePublishChart({ reads: ["missing", "n"], ...{ aliases: ["n"] } }),
        ],
      }).blockers,
    ).toEqual([
      {
        kind: "missing_chart_columns",
        ...CASES_REF,
        chartNames: ["Cases by county"],
      },
    ]);
  });

  it("finds a column of a joined dataset in that dataset", () => {
    const plan = makeDatasetPlan({
      datasets: [CASES, POPULATION],
      charts: [
        makePublishChart({
          reads: ["pop"],
          ...{ datasetIds: [CASES.id, POPULATION.id] },
        }),
      ],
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
    const plan = makeDatasetPlan({
      slice: { mode: "all_columns" },
      charts: [makePublishChart({ reads: { kind: "all" } })],
    });

    expect(plan.datasets[0]?.columns).toBe("all");
    expect(plan.blockers).toEqual([]);
    expect(plan.warnings).toEqual([]);
  });
});
