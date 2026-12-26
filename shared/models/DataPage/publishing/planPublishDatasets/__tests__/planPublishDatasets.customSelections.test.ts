import { describe, expect, it } from "vitest";
import {
  CASES,
  CASES_REF,
  makeCustomSlice,
  makeRowFilter,
  makePublishChart,
  makeDatasetPlan,
} from "$/models/DataPage/publishing/planPublishDatasets/__tests__/planPublishDatasetsTestHelpers.ts";
import type { PublishSliceConfig } from "$/models/DataPage/publishing/PublishSliceConfig/PublishSliceConfig.ts";

describe("planPublishDatasets, columns and rows the author chose", () => {
  it.each([
    ["selected", makeCustomSlice({ columns: ["État"] })],
    [
      "filtered",
      makeCustomSlice({
        columns: ["county"],
        rowFilters: [makeRowFilter("État")],
      }),
    ],
  ])("requires the exact non-ASCII case of a %s column", (_name, slice) => {
    const plan = makeDatasetPlan({
      slice,
      datasets: [{ ...CASES, availableColumns: ["état", "county"] }],
    });

    expect(plan.blockers).toEqual([
      { kind: "missing_columns", ...CASES_REF, columnNames: ["État"] },
    ]);
  });

  it("publishes only the chosen non-ASCII spelling", () => {
    const plan = makeDatasetPlan({
      slice: makeCustomSlice({ columns: ["État"] }),
      datasets: [{ ...CASES, availableColumns: ["État", "état"] }],
      charts: [makePublishChart({ reads: ["état"] })],
    });

    expect(plan.datasets[0]?.columns).toEqual(["État"]);
    expect(plan.warnings).toEqual([
      {
        kind: "held_back_columns",
        blockId: "chart-1",
        chartName: "Cases by county",
        ...CASES_REF,
        columnNames: ["état"],
      },
    ]);
  });

  it("a chart that reads every column receives only the chosen ones", () => {
    expect(
      makeDatasetPlan({
        slice: makeCustomSlice({ columns: ["county"] }),
        charts: [makePublishChart({ reads: { kind: "all" } })],
      }),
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
    [
      "a chosen column",
      makeCustomSlice({ columns: ["county", "gone"] }),
      ["gone"],
    ],
    [
      "a filtered column",
      makeCustomSlice({
        columns: ["county"],
        rowFilters: [makeRowFilter("gone")],
      }),
      ["gone"],
    ],
    [
      "both, named once",
      makeCustomSlice({
        columns: ["gone"],
        rowFilters: [makeRowFilter("gone")],
      }),
      ["gone"],
    ],
  ])(
    "publishing stops when %s no longer exists",
    (_name, slice, columnNames) => {
      expect(makeDatasetPlan({ slice }).blockers).toEqual([
        { kind: "missing_columns", ...CASES_REF, columnNames },
      ]);
    },
  );

  it("a column chosen twice, spelled differently, is published once", () => {
    const plan = makeDatasetPlan({
      slice: makeCustomSlice({ columns: ["County", "county"] }),
    });

    expect(plan.datasets[0]?.columns).toEqual(["county"]);
  });

  it("publishing stops when no column is chosen", () => {
    expect(
      makeDatasetPlan({ slice: makeCustomSlice({ columns: [] }) }).blockers,
    ).toEqual([{ kind: "no_columns_selected", ...CASES_REF }]);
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
    expect(
      makeDatasetPlan({
        slice: makeCustomSlice({
          columns: ["county"],
          rowFilters: [rowFilter],
        }),
      }).blockers,
    ).toEqual([
      { kind: "incomplete_row_filter", ...CASES_REF, columnName: "county" },
    ]);
  });

  it("a row filter can use a column that is not published", () => {
    const plan = makeDatasetPlan({
      slice: makeCustomSlice({
        columns: ["county"],
        rowFilters: [makeRowFilter("CASES")],
      }),
    });

    expect(plan.blockers).toEqual([]);
    expect(plan.datasets[0]).toMatchObject({
      columns: ["county"],
      rowFilters: [makeRowFilter("cases")],
    });
  });

  it("names the chart that uses a column held back", () => {
    expect(
      makeDatasetPlan({
        slice: makeCustomSlice({ columns: ["county"] }),
        charts: [makePublishChart({ reads: ["county", "CASES"] })],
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
      makeDatasetPlan({
        slice: makeCustomSlice({ columns: ["county"] }),
        charts: [makePublishChart({ reads: { kind: "unknown" } })],
      }).warnings,
    ).toMatchObject([{ kind: "held_back_columns", columnNames: "unknown" }]);
  });

  it("matches columns without regard to case, in the dataset's spelling", () => {
    const plan = makeDatasetPlan({
      slice: makeCustomSlice({ columns: ["County"] }),
      charts: [makePublishChart({ reads: ["COUNTY"] })],
    });

    expect(plan.datasets[0]?.columns).toEqual(["county"]);
    expect(plan.warnings).toEqual([]);
  });
});
