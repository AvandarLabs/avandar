import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { PointAggregateProperties } from "@/clients/maps/MapLayerSpatialQuery/PointAggregate/PointAggregate.constants";

/**
 * Feature properties that only the map's paint reads, so no field list or
 * table should show them under any layer. Each one copies a source column,
 * numbers a color class, or repeats a count the drawer already shows.
 *
 * A computed category value is also only for paint, but its name depends on
 * the layer. Get those names from `useSeenCategoryValueNames`.
 */
export const PAINT_PROPERTY_NAMES: ReadonlySet<string> = new Set([
  MapLayerSpatialFeatureProperties.classIndex,
  MapLayerSpatialFeatureProperties.denominator,
  MapLayerSpatialFeatureProperties.disputedStatus,
  PointAggregateProperties.abbreviated,
]);
