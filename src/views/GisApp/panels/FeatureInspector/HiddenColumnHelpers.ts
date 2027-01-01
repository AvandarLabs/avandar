import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import {
  getPlaceIdColumnsFromLayer,
  PLACE_ID_COLUMN_NAME,
} from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PlaceFeatureActionHandlers } from "@/views/GisApp/places/PlaceTool.types";

const NO_PLACES_DATASETS: ReadonlySet<Dataset.Id> = new Set();

/**
 * Identifies internal columns for `InspectorContent` and `PointResultsGroup`
 * to omit from feature fields and tables.
 */
export const HiddenColumnHelpers = {
  /** Empty places dataset IDs for feature inspection without places data. */
  NO_PLACES_DATASETS,

  /** Every name a places layer gives its internal place ID. */
  getPlaceIdNamesFromLayer(layer: MapLayer.T): string[] {
    return [
      ...new Set([
        PLACE_ID_COLUMN_NAME,
        ...getPlaceIdColumnsFromLayer(layer).map(
          QueryColumn.getDerivedColumnName,
        ),
      ]),
    ];
  },

  /** The internal names to omit from a layer's table, if any. */
  getHiddenColumnNamesFromLayer({
    layer,
    placeActions,
    seenCategoryNames,
  }: Readonly<{
    layer: MapLayer.T | undefined;
    placeActions?: PlaceFeatureActionHandlers;
    seenCategoryNames: ReadonlySet<string>;
  }>): string[] | undefined {
    const datasetId = getPlacesLayerDatasetId(
      layer,
      placeActions?.placesDatasetIds ?? NO_PLACES_DATASETS,
    );
    const hiddenNames = [
      ...(layer && datasetId
        ? HiddenColumnHelpers.getPlaceIdNamesFromLayer(layer)
        : []),
      ...seenCategoryNames,
    ];
    return hiddenNames.length > 0 ? hiddenNames : undefined;
  },
};
