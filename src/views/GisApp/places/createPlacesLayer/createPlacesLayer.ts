import { propEq } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { PLACE_ID_COLUMN_NAME } from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

function _getSortedDatasetQueryColumns({
  datasetId,
  datasetColumns,
}: Readonly<{
  datasetId: Dataset.Id;
  datasetColumns: readonly DatasetColumn.T[];
}>): QueryColumn.T[] {
  return datasetColumns
    .filter(propEq("datasetId", datasetId))
    .sort((left, right) => {
      return left.columnIdx - right.columnIdx;
    })
    .map(QueryColumn.makeFromDatasetColumn);
}

function _findDerivedColumn({
  columns,
  name,
}: Readonly<{
  columns: readonly QueryColumn.T[];
  name: string;
}>): QueryColumn.T | undefined {
  return columns.find((column) => {
    return QueryColumn.getDerivedColumnName(column) === name;
  });
}

/**
 * A point layer showing a places dataset: bound by `latitude` and
 * `longitude`, every column but the internal `place_id` in its popup, and
 * `starts_at` driving the map's time slider. The place tool adds it when a
 * places dataset is created or chosen for a map.
 */
export function createPlacesLayer(
  options: Readonly<{
    dataset: Dataset.T;
    datasetColumns: readonly DatasetColumn.T[];
  }>,
): MapLayer.T {
  const columns = _getSortedDatasetQueryColumns({
    datasetId: options.dataset.id,
    datasetColumns: options.datasetColumns,
  });
  const latitude = _findDerivedColumn({ columns, name: "latitude" });
  const longitude = _findDerivedColumn({ columns, name: "longitude" });
  if (!latitude || !longitude) {
    throw new Error(
      `Dataset '${options.dataset.id}' has no latitude and longitude columns.`,
    );
  }
  const empty = MapLayer.fromDataSource({
    dataSource: options.dataset,
    name: options.dataset.name,
  });
  const withLatitude = MapLayerUpdates.withGeoBindingAxis({
    layer: empty,
    axis: "latitude",
    column: latitude,
  });
  const withBoth = MapLayerUpdates.withGeoBindingAxis({
    layer: withLatitude,
    axis: "longitude",
    column: longitude,
  });
  const withPopup = MapLayerUpdates.withPopupColumns({
    layer: withBoth,
    columns: columns.filter((column) => {
      return QueryColumn.getDerivedColumnName(column) !== PLACE_ID_COLUMN_NAME;
    }),
  });
  const startsAt = _findDerivedColumn({ columns, name: "starts_at" });
  return startsAt
    ? MapLayerUpdates.withTimeColumn({ layer: withPopup, column: startsAt })
    : withPopup;
}
