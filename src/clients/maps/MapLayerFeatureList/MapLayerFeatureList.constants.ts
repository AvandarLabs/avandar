/** Keys a feature list row carries beside the layer's own column names. */
export const MAP_LAYER_FEATURE_LIST_ROW_KEYS = {
  /** Distance exposed by `MAP_LAYER_FEATURE_LIST_ROW_KEYS`. */
  distance: "__avandar_distance",
  /** Nearest label exposed by `MAP_LAYER_FEATURE_LIST_ROW_KEYS`. */
  nearestLabel: "__avandar_nearest_label",
  /** Longitude exposed by `MAP_LAYER_FEATURE_LIST_ROW_KEYS`. */
  longitude: "__avandar_longitude",
  /** Latitude exposed by `MAP_LAYER_FEATURE_LIST_ROW_KEYS`. */
  latitude: "__avandar_latitude",
} as const;

/** Result columns of the SQL that `compileMapLayerFeatureListSql` builds. */
export const MAP_LAYER_FEATURE_LIST_SQL_COLUMNS = {
  /** Properties exposed by `MAP_LAYER_FEATURE_LIST_SQL_COLUMNS`. */
  properties: "__avandar_properties",
  /** Longitude exposed by `MAP_LAYER_FEATURE_LIST_SQL_COLUMNS`. */
  longitude: "__avandar_longitude",
  /** Latitude exposed by `MAP_LAYER_FEATURE_LIST_SQL_COLUMNS`. */
  latitude: "__avandar_latitude",
  /** Distance meters exposed by `MAP_LAYER_FEATURE_LIST_SQL_COLUMNS`. */
  distanceMeters: "__avandar_distance_meters",
  /** Nearest label exposed by `MAP_LAYER_FEATURE_LIST_SQL_COLUMNS`. */
  nearestLabel: "__avandar_nearest_label",
} as const;

/** Zoom band a feature list compiles at, so listed polygons keep all detail. */
export const FEATURE_LIST_ZOOM_BAND = 24;
