import { isDefined } from "@avandar/utils";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getMapLayerColumnNameById } from "@/clients/maps/getMapLayerColumnNameById/getMapLayerColumnNameById";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import {
  getPlaceIdColumns,
  PLACE_ID_COLUMN_NAME,
} from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/** The query column ids a binding reads a location from. */
export function getBoundLocationColumnIdsFromLayer(
  layer: MapLayer.T,
): QueryColumn.Id[] {
  const binding = layer.geoBinding;
  const pointBinding =
    binding?.type === "binPointsToGrid" ||
    binding?.type === "aggregatePointsToBoundaries"
      ? binding.points
      : binding;
  if (pointBinding?.type === "geometryColumn") {
    return [pointBinding.column];
  }
  if (pointBinding?.type === "latLngColumns") {
    return [pointBinding.latitude, pointBinding.longitude].filter(isDefined);
  }
  return [];
}

/**
 * Column names a viewer of a map must never see: the bound location columns,
 * which hold the exact position, and a places layer's internal `place_id`
 * under every name the layer gives it.
 * A published snapshot and a live read-only popup both use this, so the two
 * cannot disagree about what is private.
 *
 * @param layer The layer as its query ran.
 * @param placesDatasetIds The workspace's places datasets.
 * @returns The forbidden column names.
 */
export function getForbiddenMapPropertyNames(
  layer: MapLayer.T,
  placesDatasetIds: ReadonlySet<Dataset.Id>,
): ReadonlySet<string> {
  const locationNames = getBoundLocationColumnIdsFromLayer(layer)
    .map((columnId) => {
      return getMapLayerColumnNameById(layer, columnId);
    })
    .filter(isDefined);
  const isPlacesLayer =
    getPlacesLayerDatasetId(layer, placesDatasetIds) !== undefined;
  const placeIdNames = isPlacesLayer
    ? [
        PLACE_ID_COLUMN_NAME,
        ...getPlaceIdColumns(layer).map(QueryColumn.getDerivedColumnName),
      ]
    : [];
  return new Set([...locationNames, ...placeIdNames]);
}
