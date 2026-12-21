import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

/** Eligible categorical columns partitioned with text columns first. */
export type CategoricalLayerColumns = {
  textColumns: QueryColumn.T[];
  otherColumns: QueryColumn.T[];
  allColumns: QueryColumn.T[];
};

function _isNonRowLevelGeoBinding(
  binding: MapLayer.GeoBinding | undefined,
): boolean {
  return (
    binding?.type === "joinToBoundaries" ||
    binding?.type === "aggregatePointsToBoundaries" ||
    binding?.type === "binPointsToGrid" ||
    binding?.type === "bufferOfLayer"
  );
}

function _getBoundColumnIds(
  binding: MapLayer.GeoBinding | undefined,
): Set<QueryColumn.Id> {
  const ids = new Set<QueryColumn.Id>();
  if (binding?.type === "latLngColumns") {
    if (binding.latitude) {
      ids.add(binding.latitude);
    }
    if (binding.longitude) {
      ids.add(binding.longitude);
    }
  } else if (binding?.type === "geometryColumn" && binding.column) {
    ids.add(binding.column);
  }
  return ids;
}

/**
 * Returns the layer columns eligible for categorical color classification,
 * excluding bound location/geometry columns, list columns, and temporal
 * columns, with text columns partitioned first.
 *
 * Used by `ClassificationEditor`, `ClassificationColorModeSelect`, and
 * `CategoricalColumnSelect`.
 */
export function getCategoricalLayerColumns(
  layer: MapLayer.T,
): CategoricalLayerColumns {
  if (_isNonRowLevelGeoBinding(layer.geoBinding)) {
    return { textColumns: [], otherColumns: [], allColumns: [] };
  }
  const boundColumnIds = _getBoundColumnIds(layer.geoBinding);
  const seenBaseIds = new Set<string>();
  const textColumns: QueryColumn.T[] = [];
  const otherColumns: QueryColumn.T[] = [];
  const combined = [
    ...layer.source.queryColumns,
    ...(layer.source.sourceColumns ?? []),
  ];

  combined.forEach((column) => {
    const baseId = column.baseColumn.id;
    if (
      seenBaseIds.has(baseId) ||
      boundColumnIds.has(column.id) ||
      QueryColumn.isList(column) ||
      AvaDataType.isTemporal(column.baseColumn.dataType)
    ) {
      return;
    }
    seenBaseIds.add(baseId);
    if (AvaDataType.isText(column.baseColumn.dataType)) {
      textColumns.push(column);
    } else {
      otherColumns.push(column);
    }
  });

  return {
    textColumns,
    otherColumns,
    allColumns: [...textColumns, ...otherColumns],
  };
}
