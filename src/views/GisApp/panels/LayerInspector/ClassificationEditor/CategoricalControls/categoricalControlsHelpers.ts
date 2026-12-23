import { getCategoricalLayerColumns } from "@/views/GisApp/panels/LayerInspector/ClassificationEditor/getCategoricalLayerColumns/getCategoricalLayerColumns";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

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
