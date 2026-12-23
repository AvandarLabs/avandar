import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { getMapLayerColumnNameById } from "@/clients/maps/getMapLayerColumnNameById/getMapLayerColumnNameById";

/**
 * True when a layer is colored by a column that its popup leaves out, so a
 * published map must not contain the column's values. `compileMapSnapshot`
 * uses it to refuse such a layer when the column also sizes its symbols, and
 * `createPublicMapConfigFromMapConfig` to hide the values its color and
 * legend hold.
 *
 * Columns are compared by the name their values have in the query result, so
 * two query columns that read the same one count as the same column.
 *
 * @param layer The layer to publish.
 * @returns False when the layer has one color, or colors by an area's
 * aggregated value.
 */
export function isColorColumnHiddenFromPopup(layer: MapLayer.T): boolean {
  const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
  const popupNames = MapLayer.toPopupColumnNames(layer);
  if (!colorColumnId || popupNames === "all") {
    return false;
  }
  const colorColumnName = getMapLayerColumnNameById(layer, colorColumnId);
  return colorColumnName === undefined || !popupNames.includes(colorColumnName);
}
