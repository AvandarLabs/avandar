import { propEq } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { CategoryValueProperty } from "../CategoryValueProperty";
import { compileLatLngOverlaySql } from "../compileLatLngOverlaySql/compileLatLngOverlaySql";
import { getBigIntCategoryColumnFromLayer } from "../getBigIntCategoryColumnFromLayer";
import type { MapOverlay } from "../compileMapLayerSpatialQuery/compileMapLayerSpatialQuery.types";
import type { MapLayerFeatureSource } from "../FeatureSourceSqlHelpers/FeatureSourceSqlHelpers";

type LatLngLayerSource = Extract<MapLayerFeatureSource, { type: "rows" }> & {
  /**
   * The column that holds each row's category as exact text. `undefined` when
   * the layer's colors need no such column.
   */
  categoryValueName: string | undefined;
};

/**
 * Adds the exact text of a BIGINT color column to the layer's rows, since the
 * browser rounds the number itself. Other layers' SQL comes back unchanged.
 */
function _withBigIntCategoryValue(
  options: Readonly<{ layer: MapLayer.T; sql: string }>,
): Pick<LatLngLayerSource, "sql" | "categoryValueName"> {
  const { layer, sql } = options;
  const column = getBigIntCategoryColumnFromLayer(layer);
  const categoryValueName = column
    ? CategoryValueProperty.getNameFromLayer(layer)
    : undefined;
  if (!column || !categoryValueName) {
    return { sql, categoryValueName: undefined };
  }
  const columnSql = quoteSqlIdentifier(
    QueryColumn.getDerivedColumnName(column),
  );
  return {
    sql: `SELECT *, CAST(${columnSql} AS VARCHAR) AS ${quoteSqlIdentifier(categoryValueName)} FROM (${sql}) AS "__avandar_lat_lng_category_source"`,
    categoryValueName,
  };
}

/**
 * A latitude and longitude layer's rows, with the map clock, AOI, and
 * spatial filter applied, plus the names of its coordinate columns and of
 * the category text it computed, if any. Use it
 * to read such a layer's points from SQL, for example to draw them, to
 * buffer them, or to list them. `undefined` when the layer's source query or
 * coordinate columns are incomplete.
 */
export function compileLatLngLayerSourceSql(
  options: Readonly<{
    layer: MapLayer.T;
    overlay: MapOverlay;
    spatialFilterEnvelopeSql: string | undefined;
  }>,
): LatLngLayerSource | undefined {
  const { layer } = options;
  const coordinates = MapLayer.toGeoBinding(layer);
  const sourceSql = structuredQueryToSql(layer.source);
  if (!coordinates || !sourceSql) {
    return undefined;
  }
  const timeColumn = layer.timeColumn
    ? layer.source.queryColumns.find(propEq("id", layer.timeColumn))
    : undefined;
  const overlaySql = compileLatLngOverlaySql({
    sourceSql,
    layer,
    overlay: options.overlay,
    latitudeColumnName: coordinates.latitudeColumnName,
    longitudeColumnName: coordinates.longitudeColumnName,
    timeColumnName: timeColumn
      ? QueryColumn.getDerivedColumnName(timeColumn)
      : undefined,
    timeColumnDataType: timeColumn?.baseColumn.dataType,
    spatialFilterEnvelopeSql: options.spatialFilterEnvelopeSql,
  });
  return {
    type: "rows",
    ..._withBigIntCategoryValue({ layer, sql: overlaySql }),
    latitudeColumnName: coordinates.latitudeColumnName,
    longitudeColumnName: coordinates.longitudeColumnName,
  };
}
