/**
 * Which columns the feature drawer's tables and fields must keep to
 * themselves, shared by `FeatureInspector` and `PointResultsTables`.
 */
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import {
  getPlaceIdColumnsFromLayer,
  PLACE_ID_COLUMN_NAME,
} from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PlaceFeatureActionHandlers } from "@/views/GisApp/places/PlaceTool.types";

/** Empty places dataset IDs for feature inspection without places data. */
export const NO_PLACES_DATASETS: ReadonlySet<Dataset.Id> = new Set();

/** Every name a places layer gives its internal `place_id`. */
export function getPlaceIdNamesFromLayer(layer: MapLayer.T): readonly string[] {
  return [
    ...new Set([
      PLACE_ID_COLUMN_NAME,
      ...getPlaceIdColumnsFromLayer(layer).map(
        QueryColumn.getDerivedColumnName,
      ),
    ]),
  ];
}

/**
 * The names a table of this layer's features must leave out: a place's
 * `place_id` and any category value a query computed. `undefined` when there
 * are none.
 */
export function getHiddenColumnNamesFromLayer({
  layer,
  placeActions,
  seenCategoryNames,
}: Readonly<{
  layer: MapLayer.T | undefined;
  placeActions?: PlaceFeatureActionHandlers;
  seenCategoryNames: ReadonlySet<string>;
}>): readonly string[] | undefined {
  const datasetId = getPlacesLayerDatasetId(
    layer,
    placeActions?.placesDatasetIds ?? NO_PLACES_DATASETS,
  );
  const hiddenNames = [
    ...(layer && datasetId ? getPlaceIdNamesFromLayer(layer) : []),
    ...seenCategoryNames,
  ];
  return hiddenNames.length > 0 ? hiddenNames : undefined;
}
