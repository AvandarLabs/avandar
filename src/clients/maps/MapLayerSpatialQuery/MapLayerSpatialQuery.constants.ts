/** Reserved columns returned by every compiled spatial map query. */
export const MapLayerSpatialQueryColumns = {
  /** Feature collection exposed by `MapLayerSpatialQueryColumns`. */
  featureCollection: "__avandar_feature_collection",
  /** Diagnostics exposed by `MapLayerSpatialQueryColumns`. */
  diagnostics: "__avandar_diagnostics",
} as const;

/** Reserved properties attached to spatial map features. */
export const MapLayerSpatialFeatureProperties = {
  /** Boundary key exposed by `MapLayerSpatialFeatureProperties`. */
  boundaryKey: "__avandar_boundary_key",
  /** Boundary name exposed by `MapLayerSpatialFeatureProperties`. */
  boundaryName: "__avandar_boundary_name",
  /**
   * Start of the property name for a category value computed in SQL. Get a
   * layer's full name from `CategoryValueProperty`.
   */
  categoryValuePrefix: "__avandar_category_value",
  /** Class index exposed by `MapLayerSpatialFeatureProperties`. */
  classIndex: "__avandar_class_index",
  /** Contributor count exposed by `MapLayerSpatialFeatureProperties`. */
  contributorCount: "__avandar_contributor_count",
  /** Denominator exposed by `MapLayerSpatialFeatureProperties`. */
  denominator: "__avandar_denominator",
  /** Disputed status exposed by `MapLayerSpatialFeatureProperties`. */
  disputedStatus: "__avandar_disputed_status",
  /** Feature ID exposed by `MapLayerSpatialFeatureProperties`. */
  featureId: "__avandar_feature_id",
  /** State exposed by `MapLayerSpatialFeatureProperties`. */
  state: "__avandar_state",
  /** Value exposed by `MapLayerSpatialFeatureProperties`. */
  value: "__avandar_value",
} as const;
