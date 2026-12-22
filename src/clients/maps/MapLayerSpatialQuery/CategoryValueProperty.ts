import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";

/**
 * The feature property that carries a category value SQL computed for a layer:
 * an aggregated cell's most common value, or a BIGINT's exact text. The query
 * compilers write it and the renderer reads it, so both take its name from
 * here.
 */
export const CategoryValueProperty = {
  /**
   * The property's name for one layer, or `undefined` when the layer is not
   * colored by a column's categories. The name ends in the color column's id,
   * so no source column can share it. A feature that has this property
   * therefore got it from the layer's own query.
   *
   * @param layer The layer whose color column names the property.
   */
  getNameFromLayer: (layer: MapLayer.T): string | undefined => {
    if (
      layer.symbology.type === "heatmap" ||
      layer.symbology.color.type !== "categorical"
    ) {
      return undefined;
    }
    const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
    return colorColumnId
      ? `${MapLayerSpatialFeatureProperties.categoryValuePrefix}_${colorColumnId}`
      : undefined;
  },

  /**
   * True when a feature property is named like a computed category value, for
   * example to keep it out of a popup's fields.
   */
  isName: (propertyName: string): boolean => {
    return propertyName.startsWith(
      MapLayerSpatialFeatureProperties.categoryValuePrefix,
    );
  },
};
