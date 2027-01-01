import { Model } from "@avandar/models";
import { propEq } from "@avandar/utils";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { getLayerSourceDatasetId } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { LocatedDatasets } from "@/views/GisApp/layers/locatedDatasets/LocatedDatasets";

/**
 * A dataset's `location_match` column wrapped as a query column, for a layer
 * whose source columns are not hydrated. Its id is the dataset column's id, so
 * the same layer always builds the same query.
 */
function _makeMatchQueryColumn(column: DatasetColumn.T): QueryColumn.T {
  return Model.make("QueryColumn", {
    id: uuid<QueryColumn.Id>(column.id),
    baseColumn: column,
    aggregation: undefined,
  });
}

/**
 * `layer` querying its dataset's `location_match` column and listing it in
 * a popup that lists its fields, so a reader sees how closely each point's
 * address matched. A popup showing every field keeps showing every field, and
 * one its author left without fields stays empty and queries nothing more.
 */
function _withMatchColumn(
  options: Readonly<{
    layer: MapLayer.T;
    matchColumnId: DatasetColumn.Id;
    datasetColumns: readonly DatasetColumn.T[];
  }>,
): MapLayer.T {
  const { layer, matchColumnId } = options;
  const queriedColumn = layer.source.queryColumns.find(
    propEq("baseColumn.id", matchColumnId),
  );
  const datasetColumn = options.datasetColumns.find(
    propEq("id", matchColumnId),
  );
  // The hydrated source column's id is the one ring labels are bound to, and
  // it keeps the catalog column's id out of a published map.
  const queryColumn =
    queriedColumn ??
    layer.source.sourceColumns?.find(
      propEq("baseColumn.id", matchColumnId),
    ) ??
    (datasetColumn ? _makeMatchQueryColumn(datasetColumn) : undefined);
  // A grouped row has no single match to show.
  const isGrouped = Object.keys(layer.source.aggregations).length > 0;
  const { columnIds } = layer.popup;
  const showsNoFields = columnIds !== "all" && columnIds.length === 0;
  if (!queryColumn || isGrouped || showsNoFields) {
    return layer;
  }
  const hasPopupColumn =
    columnIds === "all" || columnIds.includes(queryColumn.id);
  if (queriedColumn && hasPopupColumn) {
    return layer;
  }
  return {
    ...layer,
    source: {
      ...layer.source,
      queryColumns: queriedColumn
        ? layer.source.queryColumns
        : [...layer.source.queryColumns, queryColumn],
    },
    popup: {
      ...layer.popup,
      columnIds: hasPopupColumn ? columnIds : [...columnIds, queryColumn.id],
    },
  };
}

/** One layer with its located dataset's defaults applied. */
function _withLocatedLayerDefaults(
  options: Readonly<{
    layer: MapLayer.T;
    locatedDatasets: LocatedDatasets;
    datasetColumns: readonly DatasetColumn.T[];
  }>,
): MapLayer.T {
  const { layer, datasetColumns } = options;
  const datasetId = getLayerSourceDatasetId(layer);
  const matchColumnId = datasetId
    ? options.locatedDatasets.get(datasetId)
    : undefined;
  if (!matchColumnId || !MapLayer.canSpreadStackedPoints(layer)) {
    return layer;
  }
  return _withMatchColumn({
    layer:
      layer.spreadsStackedPoints === undefined
        ? { ...layer, spreadsStackedPoints: true }
        : layer,
    matchColumnId,
    datasetColumns,
  });
}

/**
 * The map config to load and draw. Each point layer of a dataset with
 * location settings fans out its stacked points unless its author chose
 * otherwise, and queries and shows `location_match` unless its popup shows no
 * fields, so nobody reads a district's center as an address. Other layers come
 * back unchanged, and so does the config when no layer changed.
 *
 * Use it wherever a map is drawn or published, for example before compiling
 * layer queries. The result is never saved.
 */
export function withLocatedDatasetDefaults(
  options: Readonly<{
    mapConfig: AvaMapConfig.T;
    locatedDatasets: LocatedDatasets;
    datasetColumns: readonly DatasetColumn.T[];
  }>,
): AvaMapConfig.T {
  const { mapConfig, locatedDatasets, datasetColumns } = options;
  const layers = mapConfig.layers.map((layer) => {
    return _withLocatedLayerDefaults({
      layer,
      locatedDatasets,
      datasetColumns,
    });
  });
  const isUnchanged = layers.every((layer, layerIndex) => {
    return layer === mapConfig.layers[layerIndex];
  });
  return isUnchanged ? mapConfig : { ...mapConfig, layers };
}
