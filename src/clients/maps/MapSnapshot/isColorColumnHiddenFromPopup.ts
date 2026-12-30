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
 * two query columns that read the same one count as the same column. A color
 * column the query no longer reads is hidden even from a popup that shows
 * every field, because that popup only shows queried columns.
 *
 * @param layer The layer to publish.
 * @returns False when the layer has one color, or colors by an area's
 * aggregated value.
 */
export function isColorColumnHiddenFromPopup(layer: MapLayer.T): boolean {
  const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
  if (!colorColumnId) {
    return false;
  }
  const colorColumnName = getMapLayerColumnNameById(layer, colorColumnId);
  if (colorColumnName === undefined) {
    return true;
  }
  const popupNames = MapLayer.toPopupColumnNames(layer);
  return popupNames !== "all" && !popupNames.includes(colorColumnName);
}
