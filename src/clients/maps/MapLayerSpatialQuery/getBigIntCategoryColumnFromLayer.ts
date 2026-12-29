import { propEq } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

/**
 * The layer's classified color column when that column is BIGINT, which a
 * browser cannot hold exactly as a JavaScript number. Undefined for heatmaps,
 * for layers not colored by category, and for every other column type.
 *
 * @param layer The map layer whose classified color column is checked.
 * @returns The BIGINT color column, or undefined.
 */
export function getBigIntCategoryColumnFromLayer(
  layer: MapLayer.T,
): QueryColumn.T | undefined {
  if (
    layer.symbology.type === "heatmap" ||
    layer.symbology.color.type !== "categorical"
  ) {
    return undefined;
  }
  const columnId = MapLayer.getClassifiedColorColumnId(layer);
  if (!columnId) {
    return undefined;
  }
  const column = layer.source.queryColumns.find(propEq("id", columnId));
  return column?.baseColumn.dataType === "bigint" ? column : undefined;
}
