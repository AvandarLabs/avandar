import { isDefined } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getForbiddenMapPropertyNames } from "@/clients/maps/getForbiddenMapPropertyNames/getForbiddenMapPropertyNames";
import { getMapLayerColumnNameById } from "@/clients/maps/getMapLayerColumnNameById/getMapLayerColumnNameById";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { getPaintValueColumnName } from "@/views/GisApp/layers/useAvaMapRender/getPaintValueColumnName";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

/**
 * The reserved properties the renderer reads to paint and describe a
 * feature. Every other `__avandar_*` key a query attaches (such as a
 * boundary's key or name) is dropped.
 */
const RENDER_PROPERTY_NAMES: readonly string[] = [
  MapLayerSpatialFeatureProperties.classIndex,
  MapLayerSpatialFeatureProperties.contributorCount,
  MapLayerSpatialFeatureProperties.denominator,
  MapLayerSpatialFeatureProperties.disputedStatus,
  MapLayerSpatialFeatureProperties.featureId,
  MapLayerSpatialFeatureProperties.state,
  MapLayerSpatialFeatureProperties.value,
  PointAggregateProperties.pointCount,
  PointAggregateProperties.abbreviated,
];

/** The popup's columns, with "all fields" meaning every queried column. */
function _getPopupPropertyNames(layer: MapLayer.T): readonly string[] {
  const popupNames = MapLayer.toPopupColumnNames(layer);
  return popupNames === "all"
    ? layer.source.queryColumns.map(QueryColumn.getDerivedColumnName)
    : popupNames;
}

/**
 * The reserved properties a feature of `layer` may carry for the renderer. A
 * color column can have a reserved name, and the property then holds the
 * column's value unless the map computed it: a class index always is, and an
 * aggregated cell carries only computed properties.
 */
function _getRenderPropertyNames(
  options: Readonly<{ layer: MapLayer.T; isAggregated: boolean }>,
): string[] {
  const { layer, isAggregated } = options;
  const colorColumnId = MapLayer.getClassifiedColorColumnId(layer);
  const colorColumnName = colorColumnId
    ? getMapLayerColumnNameById(layer, colorColumnId)
    : undefined;
  return RENDER_PROPERTY_NAMES.filter((name) => {
    return (
      isAggregated ||
      name === MapLayerSpatialFeatureProperties.classIndex ||
      name !== colorColumnName
    );
  });
}

/**
 * Every property name a published feature of `layer` may carry. A forbidden
 * column stays out even when it is named like a property the renderer reads.
 * A color column the popup leaves out stays out too: a published feature is
 * painted by its class index, so its color value would only be disclosed.
 */
function _getAllowedPropertyNames({
  layer,
  placesDatasetIds,
  isAggregated,
}: {
  layer: MapLayer.T;
  placesDatasetIds: ReadonlySet<Dataset.Id>;
  isAggregated: boolean;
}): ReadonlySet<string> {
  const forbidden = getForbiddenMapPropertyNames(layer, placesDatasetIds);
  const candidates = [
    ..._getPopupPropertyNames(layer),
    getPaintValueColumnName(layer),
    ..._getRenderPropertyNames({ layer, isAggregated }),
  ].filter(isDefined);
  return new Set(
    candidates.filter((name) => {
      return !forbidden.has(name);
    }),
  );
}

/**
 * Cuts each feature's properties to what the layer's popup shows, what sizes
 * or weights it, and the reserved properties the renderer needs. A bound
 * geometry, latitude, or longitude column and a places layer's `place_id`
 * are never kept, even when the popup lists them.
 *
 * @param options.layer The layer as its query ran, so a popup set to all
 * fields covers every column the viewer would see.
 * @param options.featureCollection The features the layer draws.
 * @param options.placesDatasetIds The workspace's places datasets.
 * @param options.isAggregated True when DuckDB aggregated the layer's points
 * into cells.
 * @returns The features with only allowed properties.
 */
export function cutSnapshotFeatureProperties(
  options: Readonly<{
    layer: MapLayer.T;
    featureCollection: GeoJSON.FeatureCollection;
    placesDatasetIds: ReadonlySet<Dataset.Id>;
    isAggregated: boolean;
  }>,
): GeoJSON.FeatureCollection {
  const allowed = _getAllowedPropertyNames({
    layer: options.layer,
    placesDatasetIds: options.placesDatasetIds,
    isAggregated: options.isAggregated,
  });
  return {
    ...options.featureCollection,
    features: options.featureCollection.features.map((feature) => {
      const properties = Object.fromEntries(
        Object.entries(feature.properties ?? {}).filter(([name]) => {
          return allowed.has(name);
        }),
      );
      return { ...feature, properties };
    }),
  };
}
