import { isDefined } from "@avandar/utils";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { getForbiddenMapPropertyNames } from "@/clients/maps/getForbiddenMapPropertyNames/getForbiddenMapPropertyNames";
import { getMapLayerColumnNameById } from "@/clients/maps/getMapLayerColumnNameById/getMapLayerColumnNameById";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";
import { normalizeLayerValue } from "@/views/GisApp/layers/classifyLayerValues/normalizeLayerValue/normalizeLayerValue";
import { DisputedBoundary } from "@/views/GisApp/layers/DisputedBoundary/DisputedBoundary";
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
 * column's value unless the map computed it, as it does for every property of
 * an aggregated cell. A class index and a disputed status are allowed here
 * because `_isPublishableValue` checks them on each feature.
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
      name === MapLayerSpatialFeatureProperties.disputedStatus ||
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
 * True when the map computed the feature's class index. A feature with no
 * class keeps the value of a color column that has the property's name, and
 * that value is one the layer's color cannot classify.
 */
function _hasComputedClassIndex({
  layer,
  properties,
}: {
  layer: MapLayer.T;
  properties: Readonly<Record<string, unknown>>;
}): boolean {
  const { symbology } = layer;
  const value = properties[MapLayerSpatialFeatureProperties.classIndex];
  const normalization =
    symbology.type !== "heatmap" && symbology.color.type === "graduated"
      ? symbology.color.normalization
      : undefined;
  return Number.isFinite(
    normalization
      ? normalizeLayerValue(
          value,
          properties[MapLayerSpatialFeatureProperties.denominator],
          normalization.multiplier,
        )
      : value,
  );
}

/**
 * True when a feature may carry its value of an allowed property. A disputed
 * status is a source column's raw value, so only one that the layer's public
 * config already lists is published. Any other draws as settled without it.
 */
function _isPublishableValue({
  layer,
  properties,
  name,
}: {
  layer: MapLayer.T;
  properties: Readonly<Record<string, unknown>>;
  name: string;
}): boolean {
  if (name === MapLayerSpatialFeatureProperties.disputedStatus) {
    return (
      DisputedBoundary.getStatusFromValue({
        value: properties[name],
        values: layer.disputedStatusValues,
      }) !== "settled"
    );
  }
  return (
    name !== MapLayerSpatialFeatureProperties.classIndex ||
    _hasComputedClassIndex({ layer, properties })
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
      const sourceProperties = feature.properties ?? {};
      const properties = Object.fromEntries(
        Object.entries(sourceProperties).filter(([name]) => {
          return (
            allowed.has(name) &&
            _isPublishableValue({
              layer: options.layer,
              properties: sourceProperties,
              name,
            })
          );
        }),
      );
      return { ...feature, properties };
    }),
  };
}
