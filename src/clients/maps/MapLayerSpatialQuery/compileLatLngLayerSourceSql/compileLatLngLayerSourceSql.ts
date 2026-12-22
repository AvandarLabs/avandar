import { propEq } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { CategoryValueProperty } from "../CategoryValueProperty";
import { compileLatLngOverlaySql } from "../compileLatLngOverlaySql/compileLatLngOverlaySql";
import type { MapOverlay } from "../compileMapLayerSpatialQuery/compileMapLayerSpatialQuery.types";
import type { MapLayerFeatureSource } from "../FeatureSourceSqlHelpers/FeatureSourceSqlHelpers";

function _getBigIntCategoricalColumnName(
  layer: MapLayer.T,
): string | undefined {
  if (
    layer.symbology.type === "heatmap" ||
    layer.symbology.color.type !== "categorical"
  ) {
    return undefined;
  }
  const columnId = MapLayer.getClassifiedColorColumnId(layer);
  if (!columnId) {
    return undefined;
  }
  const column = layer.source.queryColumns.find(propEq("id", columnId));
  if (column?.baseColumn.dataType !== "bigint") {
    return undefined;
  }
  return QueryColumn.getDerivedColumnName(column);
}

/**
 * Adds the exact text of a BIGINT color column to the layer's rows, since the
 * browser rounds the number itself. Other layers' SQL comes back unchanged.
 */
function _withBigIntCategoryValue(
  options: Readonly<{ layer: MapLayer.T; sql: string }>,
): string {
  const { layer, sql } = options;
  const columnName = _getBigIntCategoricalColumnName(layer);
  const propertyName = CategoryValueProperty.getNameFromLayer(layer);
  return columnName && propertyName
    ? `SELECT *, CAST(${quoteSqlIdentifier(columnName)} AS VARCHAR) AS ${quoteSqlIdentifier(propertyName)} FROM (${sql}) AS "__avandar_lat_lng_category_source"`
    : sql;
}

/**
 * A latitude and longitude layer's rows, with the map clock, AOI, and
 * spatial filter applied, plus the names of its coordinate columns. Use it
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
): Extract<MapLayerFeatureSource, { type: "rows" }> | undefined {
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
    sql: _withBigIntCategoryValue({ layer, sql: overlaySql }),
    latitudeColumnName: coordinates.latitudeColumnName,
    longitudeColumnName: coordinates.longitudeColumnName,
  };
}
