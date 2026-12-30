import { isDefined } from "@avandar/utils";
import { match } from "ts-pattern";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getPlaceIdColumnsFromLayer } from "@/views/GisApp/places/withPlaceIdColumn/withPlaceIdColumn";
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
  const boundColumnIds = match(binding)
    .with({ type: "latLngColumns" }, ({ latitude, longitude }) => {
      return [latitude, longitude];
    })
    .with({ type: "geometryColumn" }, ({ column }) => {
      return [column];
    })
    .with(
      { type: "joinToBoundaries" },
      { type: "aggregatePointsToBoundaries" },
      { type: "binPointsToGrid" },
      { type: "bufferOfLayer" },
      undefined,
      () => {
        return [];
      },
    )
    .exhaustive();
  return new Set(boundColumnIds.filter(isDefined));
}

function _getBoundBaseColumnIds(
  options: Readonly<{
    combined: readonly QueryColumn.T[];
    boundColumnIds: ReadonlySet<QueryColumn.Id>;
  }>,
): Set<string> {
  const boundBaseIds = new Set<string>();
  options.combined.forEach((column) => {
    if (options.boundColumnIds.has(column.id)) {
      boundBaseIds.add(column.baseColumn.id);
    }
  });
  return boundBaseIds;
}

/**
 * Returns the layer columns eligible for categorical color classification,
 * excluding bound location/geometry columns (by both query column ID and
 * `baseColumn.id`), a places layer's `place_id` under any alias, list
 * columns, and temporal columns, with text columns partitioned first.
 *
 * Used by `ClassificationEditor`, `ClassificationColorModeSelect`,
 * `CategoricalControls`, and `CategoricalColumnSelect`.
 */
export function getCategoricalColumnsFromLayer(
  layer: MapLayer.T,
  options?: Readonly<{ isPlacesLayer?: boolean }>,
): CategoricalLayerColumns {
  if (_isNonRowLevelGeoBinding(layer.geoBinding)) {
    return { textColumns: [], otherColumns: [], allColumns: [] };
  }
  const boundColumnIds = _getBoundColumnIds(layer.geoBinding);
  const combined = [
    ...layer.source.queryColumns,
    ...(layer.source.sourceColumns ?? []),
  ];
  const boundBaseIds = _getBoundBaseColumnIds({ combined, boundColumnIds });
  const placeIdColumns = options?.isPlacesLayer
    ? getPlaceIdColumnsFromLayer(layer)
    : [];
  const seenBaseIds = new Set<string>();
  const textColumns: QueryColumn.T[] = [];
  const otherColumns: QueryColumn.T[] = [];

  combined.forEach((column) => {
    const baseId = column.baseColumn.id;
    if (
      seenBaseIds.has(baseId) ||
      boundColumnIds.has(column.id) ||
      boundBaseIds.has(baseId) ||
      placeIdColumns.includes(column) ||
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
