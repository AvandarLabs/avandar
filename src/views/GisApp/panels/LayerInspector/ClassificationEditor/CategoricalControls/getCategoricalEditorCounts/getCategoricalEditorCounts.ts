import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";
import type { CategoricalColor } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/CategoricalControls/categoricalControlsHelpers";

/** Counts beside each class of the categorical editor's list. */
type CategoricalEditorCounts = {
  /** One count per category, undefined while it is unknown. */
  categoryCounts: ReadonlyArray<number | undefined>;
  otherCount: number | undefined;
};

type CategoricalEditorCountsOptions = {
  color: CategoricalColor;
  legendEntries: readonly MapLayer.LegendEntry[];
  distinctData: ColumnDistinctValuesResult | undefined;
  /** Counts for the values `getUncountedCategoryValues` lists. */
  uncountedValuesData?: ColumnDistinctValuesResult;
  /** Undefined until the layer's data shows whether points are aggregated. */
  isAggregated: boolean | undefined;
};

/** Each saved category's value, trimmed, in category order. */
function _getTrimmedCategoryValues(color: CategoricalColor): string[] {
  return color.categories.map((category) => {
    return category.value.trim();
  });
}

/** Trimmed non-blank saved values, each listed once. */
function _getCategoryValues(color: CategoricalColor): string[] {
  return [...new Set(_getTrimmedCategoryValues(color))].filter((value) => {
    return value !== "";
  });
}

/**
 * Counts rows from the column's distinct values. Other is every remaining
 * row, so it is known only once each category's own count is.
 */
function _getRowCounts(
  options: Readonly<
    Pick<
      CategoricalEditorCountsOptions,
      "color" | "distinctData" | "uncountedValuesData"
    >
  >,
): CategoricalEditorCounts {
  const { color, distinctData, uncountedValuesData } = options;
  const countsByValue = new Map(
    [
      ...(uncountedValuesData?.values ?? []),
      ...(distinctData?.values ?? []),
    ].map((entry) => {
      return [entry.value, entry.count] as const;
    }),
  );
  // Once every value was looked up, a missing one has no rows.
  const isEveryValueKnown =
    distinctData !== undefined &&
    (!distinctData.hasMore || uncountedValuesData !== undefined);
  const getCount = (value: string): number | undefined => {
    return countsByValue.get(value) ?? (isEveryValueKnown ? 0 : undefined);
  };
  const knownCounts = _getCategoryValues(color).map(getCount);
  const configuredRowCount = knownCounts.reduce<number>((total, count) => {
    return total + (count ?? 0);
  }, 0);
  const savedValues = _getTrimmedCategoryValues(color);
  return {
    categoryCounts: savedValues.map((value, index) => {
      if (value === "") {
        return undefined;
      }
      // The map gives a row to the first category that matches it, so a
      // repeated value never gets any.
      return savedValues.indexOf(value) === index ? getCount(value) : 0;
    }),
    otherCount:
      distinctData === undefined || knownCounts.includes(undefined)
        ? undefined
        : Math.max(0, distinctData.totalRowCount - configuredRowCount),
  };
}

/**
 * Lists the layer's saved category values that the loaded top values do not
 * count, so `CategoricalControls` can look up their row counts separately.
 * Empty when the column's every value was loaded.
 */
export function getUncountedCategoryValues(
  options: Readonly<{
    color: CategoricalColor;
    distinctData: ColumnDistinctValuesResult | undefined;
  }>,
): string[] {
  const { color, distinctData } = options;
  if (!distinctData?.hasMore) {
    return [];
  }
  const countedValues = new Set(
    distinctData.values.map((entry) => {
      return entry.value;
    }),
  );
  return _getCategoryValues(color).filter((value) => {
    return !countedValues.has(value);
  });
}

/**
 * Gets the count `CategoricalControls` shows beside each category and Other.
 *
 * The legend's counts are used only when the map draws one feature per row.
 * An aggregated layer's legend counts grid cells, so its counts, and those of
 * a layer whose data has not loaded, come from the column's rows instead and
 * stay undefined until those are known.
 */
export function getCategoricalEditorCounts(
  options: Readonly<CategoricalEditorCountsOptions>,
): CategoricalEditorCounts {
  const { color, legendEntries, isAggregated } = options;
  const valueEntries = legendEntries.filter((entry) => {
    return entry.type === "value";
  });
  const isLegendAligned =
    color.categories.length > 0 &&
    color.categories.every((category, index) => {
      return (
        valueEntries[index]?.label ===
        (category.label.trim() || category.value.trim())
      );
    });
  if (isAggregated !== false || !isLegendAligned) {
    return _getRowCounts(options);
  }
  return {
    categoryCounts: color.categories.map((_, index) => {
      return valueEntries[index]?.count;
    }),
    otherCount: valueEntries[color.categories.length]?.count ?? 0,
  };
}
