import { Model } from "@avandar/models";
import { prop } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getPlacesLayerDatasetId } from "@/views/GisApp/places/getPlacesLayerDatasetId/getPlacesLayerDatasetId";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/** The places column that identifies a row. Edit, Move, and Delete read it. */
export const PLACE_ID_COLUMN_NAME = "place_id";

function _isNamedPlaceId(column: QueryColumn.T): boolean {
  return QueryColumn.getDerivedColumnName(column) === PLACE_ID_COLUMN_NAME;
}

/**
 * Whether a places layer's query column is its internal `place_id`: the
 * column it reads or the result it produces has that name. An `outputAlias`
 * therefore does not hide it.
 */
export function isPlaceIdColumn(column: QueryColumn.T): boolean {
  return (
    column.baseColumn.name === PLACE_ID_COLUMN_NAME ||
    QueryColumn.getSourceColumnName(column) === PLACE_ID_COLUMN_NAME ||
    _isNamedPlaceId(column)
  );
}

/**
 * Every column of a places layer that holds its internal `place_id`, among
 * both the columns it queries and the ones its source offers. A column with
 * the same base column as one of them counts too, whatever it is named. Use
 * it to keep `place_id` out of anything a reader sees. Only call it for a
 * places layer: another dataset's `place_id` is an ordinary column.
 */
export function getPlaceIdColumnsFromLayer(layer: MapLayer.T): QueryColumn.T[] {
  const columns = [
    ...layer.source.queryColumns,
    ...(layer.source.sourceColumns ?? []),
  ];
  const placeIdBaseIds = new Set(
    columns.filter(isPlaceIdColumn).map(prop("baseColumn.id")),
  );
  return columns.filter((column) => {
    return placeIdBaseIds.has(column.baseColumn.id);
  });
}

/**
 * A places column wrapped as a query column whose id is the dataset
 * column's id, so the same layer always builds the same query.
 */
function _makePlaceIdQueryColumn(column: DatasetColumn.T): QueryColumn.T {
  return Model.make("QueryColumn", {
    id: uuid<QueryColumn.Id>(column.id),
    baseColumn: column,
    aggregation: undefined,
  });
}

/**
 * Makes a places layer query and carry `place_id` on every feature, even
 * when its popup does not show that column, so the feature inspector can
 * edit, move, or delete the clicked place. Other layers come back unchanged.
 * The result is only for loading and drawing the layer; it is never saved.
 */
export function withPlaceIdColumn(
  options: Readonly<{
    layer: MapLayer.T;
    placesDatasetIds: ReadonlySet<Dataset.Id>;
    datasetColumns: readonly DatasetColumn.T[];
  }>,
): MapLayer.T {
  const { layer } = options;
  const datasetId = getPlacesLayerDatasetId(layer, options.placesDatasetIds);
  const datasetColumn = options.datasetColumns.find((column) => {
    return (
      column.datasetId === datasetId && column.name === PLACE_ID_COLUMN_NAME
    );
  });
  const queryColumn =
    layer.source.queryColumns.find(_isNamedPlaceId) ??
    (datasetColumn ? _makePlaceIdQueryColumn(datasetColumn) : undefined);
  if (!datasetId || !queryColumn) {
    return layer;
  }
  const hasQueryColumn = layer.source.queryColumns.includes(queryColumn);
  const { columnIds } = layer.popup;
  const hasPopupColumn =
    columnIds === "all" || columnIds.includes(queryColumn.id);
  if (hasQueryColumn && hasPopupColumn) {
    return layer;
  }
  return {
    ...layer,
    source: {
      ...layer.source,
      queryColumns: hasQueryColumn
        ? layer.source.queryColumns
        : [...layer.source.queryColumns, queryColumn],
    },
    popup: {
      ...layer.popup,
      columnIds:
        columnIds === "all" || hasPopupColumn
          ? columnIds
          : [...columnIds, queryColumn.id],
    },
  };
}
