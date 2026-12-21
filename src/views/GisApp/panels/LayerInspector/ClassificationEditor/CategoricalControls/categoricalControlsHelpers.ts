import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { ColumnDistinctValuesResult } from "@/clients/queries/ColumnDistinctValues/ColumnDistinctValues.types";

/** Categorical color branch of `MapLayer.Color`. */
export type CategoricalColor = Extract<MapLayer.Color, { type: "categorical" }>;

/** True when a categorical layer has no populated categories yet. */
export function needsCategoricalAutoPopulate(
  categories: readonly MapLayer.CategoryColor[],
): boolean {
  return (
    categories.length === 0 ||
    categories.every((category) => {
      return category.value === "" && category.label === "";
    })
  );
}

/**
 * Stable filter signature used to guard auto-population against filter races.
 */
export function serializeLayerFiltersKey(layer: MapLayer.T): string {
  return layer.source.filters.rules.length > 0
    ? JSON.stringify(layer.source.filters)
    : "";
}

/**
 * Finds the active categorical column strictly among eligible layer columns.
 */
export function findActiveCategoricalColumn(
  options: Readonly<{
    layer: MapLayer.T;
    color: CategoricalColor;
    isPlacesLayer: boolean;
  }>,
): QueryColumn.T | undefined {
  const { layer, color, isPlacesLayer } = options;
  if (color.value.type !== "queryColumn") {
    return undefined;
  }
  const columnId = color.value.column;
  const eligibleColumns = getCategoricalLayerColumns(layer, {
    isPlacesLayer,
  }).allColumns;
  return eligibleColumns.find((column) => {
    return column.id === columnId;
  });
}

function _getDistinctCounts(
  options: Readonly<{
    color: CategoricalColor;
    distinctData: ColumnDistinctValuesResult | undefined;
  }>,
): {
  categoryCounts: ReadonlyArray<number | undefined>;
  otherCount: number | undefined;
} {
  const countsByValue = new Map(
    (options.distinctData?.values ?? []).map((entry) => {
      return [entry.value, entry.count] as const;
    }),
  );
  return {
    categoryCounts: options.color.categories.map((category) => {
      return countsByValue.get(category.value);
    }),
    otherCount: undefined,
  };
}

/**
 * Resolves per-category counts for the editor list, preferring true row counts
 * on aggregated layers.
 */
export function getCategoricalEditorCounts(
  options: Readonly<{
    color: CategoricalColor;
    legendEntries: readonly MapLayer.LegendEntry[];
    distinctData: ColumnDistinctValuesResult | undefined;
    isAggregated: boolean;
  }>,
): {
  categoryCounts: ReadonlyArray<number | undefined>;
  otherCount: number | undefined;
} {
  const { color, legendEntries, distinctData, isAggregated } = options;
  if (isAggregated && distinctData) {
    return _getDistinctCounts({ color, distinctData });
  }
  const valueEntries = legendEntries.filter((entry) => {
    return entry.type === "value";
  });
  const expectedLabels = color.categories.map((category) => {
    return category.label.trim() || category.value;
  });
  const isLegendAligned =
    color.categories.length > 0 &&
    valueEntries.length >= color.categories.length &&
    expectedLabels.every((expectedLabel, index) => {
      return valueEntries[index]?.label === expectedLabel;
    });
  if (isLegendAligned) {
    return {
      categoryCounts: color.categories.map((_, index) => {
        return valueEntries[index]?.count;
      }),
      otherCount: valueEntries[color.categories.length]?.count ?? 0,
    };
  }
  return _getDistinctCounts({ color, distinctData });
}
