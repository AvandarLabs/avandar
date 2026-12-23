import { describe, expect, it } from "vitest";
import {
  getCategoricalEditorCounts,
  getUncountedCategoryValues,
} from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalEditorCountsHelpers/categoricalEditorCountsHelpers";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";

const COLUMN_ID = "11111111-1111-4111-8111-111111111111" as QueryColumn.Id;

function _makeColor(values: readonly string[]): CategoricalColor {
  return {
    type: "categorical",
    value: { type: "queryColumn", column: COLUMN_ID },
    categories: values.map((value) => {
      return { value, label: "", color: "#0072b2" };
    }),
    other: { color: "#969696", label: "" },
    noData: { color: "#ced4da", label: "" },
  };
}

function _makeLegendEntry(
  options: Readonly<{ label: string; count: number }>,
): MapLayer.LegendEntry {
  return { type: "value", color: "#0072b2", ...options };
}

function _makeDistinctData(
  options: Readonly<{
    counts: Record<string, number>;
    totalDistinctCount?: number;
    totalRowCount?: number;
  }>,
): ColumnDistinctValuesResult {
  const values = Object.entries(options.counts).map(([value, count]) => {
    return { value, count };
  });
  const totalDistinctCount = options.totalDistinctCount ?? values.length;
  return {
    values,
    totalDistinctCount,
    totalRowCount:
      options.totalRowCount ??
      values.reduce((total, { count }) => {
        return total + count;
      }, 0),
    hasMore: totalDistinctCount > values.length,
  };
}

describe("getCategoricalEditorCounts", () => {
  it("reads a padded saved value's legend count when points are drawn one by one", () => {
    expect(
      getCategoricalEditorCounts({
        color: _makeColor([" Clinic "]),
        legendEntries: [_makeLegendEntry({ label: "Clinic", count: 7 })],
        distinctData: _makeDistinctData({ counts: { Clinic: 42 } }),
        isAggregated: false,
      }),
    ).toEqual({ categoryCounts: [7], otherCount: 0 });
  });

  it("reads a padded saved value's row count when points are aggregated", () => {
    expect(
      getCategoricalEditorCounts({
        color: _makeColor([" Clinic "]),
        legendEntries: [_makeLegendEntry({ label: "Clinic", count: 7 })],
        distinctData: _makeDistinctData({ counts: { Clinic: 42 } }),
        isAggregated: true,
      }),
    ).toEqual({ categoryCounts: [42], otherCount: 0 });
  });

  it("counts the rows of every unconfigured value as Other when points are aggregated", () => {
    expect(
      getCategoricalEditorCounts({
        color: _makeColor(["Clinic"]),
        legendEntries: [
          _makeLegendEntry({ label: "Clinic", count: 7 }),
          _makeLegendEntry({ label: "", count: 1 }),
        ],
        distinctData: _makeDistinctData({
          counts: { Clinic: 4200, Lab: 3800 },
        }),
        isAggregated: true,
      }),
    ).toEqual({ categoryCounts: [4200], otherCount: 3800 });
  });

  it.each([true, undefined])(
    "withholds legend counts until row counts load when isAggregated is %s",
    (isAggregated) => {
      expect(
        getCategoricalEditorCounts({
          color: _makeColor(["Clinic"]),
          legendEntries: [
            _makeLegendEntry({ label: "Clinic", count: 7 }),
            _makeLegendEntry({ label: "", count: 1 }),
          ],
          distinctData: undefined,
          isAggregated,
        }),
      ).toEqual({ categoryCounts: [undefined], otherCount: undefined });
    },
  );

  it("includes rows beyond the loaded values in Other when the top values are truncated", () => {
    expect(
      getCategoricalEditorCounts({
        color: _makeColor(["Clinic"]),
        legendEntries: [],
        distinctData: _makeDistinctData({
          counts: { Clinic: 60, Lab: 30 },
          totalDistinctCount: 5,
          totalRowCount: 100,
        }),
        isAggregated: true,
      }),
    ).toEqual({ categoryCounts: [60], otherCount: 40 });
  });

  it("counts a saved value outside the top values from its own lookup", () => {
    const options = {
      color: _makeColor(["Clinic", "Hospice"]),
      legendEntries: [],
      distinctData: _makeDistinctData({
        counts: { Clinic: 60, Lab: 30 },
        totalDistinctCount: 5,
        totalRowCount: 100,
      }),
      isAggregated: true,
    };

    expect(getCategoricalEditorCounts(options)).toEqual({
      categoryCounts: [60, undefined],
      otherCount: undefined,
    });
    expect(
      getCategoricalEditorCounts({
        ...options,
        uncountedValuesData: _makeDistinctData({ counts: { Hospice: 4 } }),
      }),
    ).toEqual({ categoryCounts: [60, 4], otherCount: 36 });
  });

  it.each([true, undefined])(
    "counts rows only for the first of two saved values that trim to the same text when isAggregated is %s",
    (isAggregated) => {
      expect(
        getCategoricalEditorCounts({
          color: _makeColor([" 3 ", "3"]),
          legendEntries: [],
          distinctData: _makeDistinctData({ counts: { "3": 7, "4": 2 } }),
          isAggregated,
        }),
      ).toEqual({ categoryCounts: [7, 0], otherCount: 2 });
    },
  );

  it("counts rows only for the first of two equal saved values outside the top values", () => {
    expect(
      getCategoricalEditorCounts({
        color: _makeColor(["Hospice", "Clinic", " Hospice"]),
        legendEntries: [],
        distinctData: _makeDistinctData({
          counts: { Clinic: 60, Lab: 30 },
          totalDistinctCount: 5,
          totalRowCount: 100,
        }),
        uncountedValuesData: _makeDistinctData({ counts: { Hospice: 4 } }),
        isAggregated: true,
      }),
    ).toEqual({ categoryCounts: [4, 60, 0], otherCount: 36 });
  });

  it("reports zero rows for a saved value no longer in the column", () => {
    expect(
      getCategoricalEditorCounts({
        color: _makeColor(["Clinic", "Closed"]),
        legendEntries: [],
        distinctData: _makeDistinctData({ counts: { Clinic: 6, Lab: 2 } }),
        isAggregated: true,
      }),
    ).toEqual({ categoryCounts: [6, 0], otherCount: 2 });
  });
});

describe("getUncountedCategoryValues", () => {
  it("lists trimmed saved values missing from truncated top values", () => {
    expect(
      getUncountedCategoryValues({
        color: _makeColor([" Hospice ", "", "Clinic"]),
        distinctData: _makeDistinctData({
          counts: { Clinic: 60 },
          totalDistinctCount: 5,
        }),
      }),
    ).toEqual(["Hospice"]);
  });

  it("lists nothing when every value of the column was loaded", () => {
    expect(
      getUncountedCategoryValues({
        color: _makeColor(["Closed"]),
        distinctData: _makeDistinctData({ counts: { Clinic: 60 } }),
      }),
    ).toEqual([]);
  });
});
