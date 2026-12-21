import { propEq } from "@avandar/utils";
import { quoteSqlIdentifier } from "@avandar/utils/sql";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { compileLatLngOverlaySql } from "../compileLatLngOverlaySql/compileLatLngOverlaySql";
import { MapLayerSpatialFeatureProperties } from "../MapLayerSpatialQuery.constants";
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
  const bigIntCategoryColumnName = _getBigIntCategoricalColumnName(layer);
  const sql = bigIntCategoryColumnName
    ? `SELECT *, CAST(${quoteSqlIdentifier(bigIntCategoryColumnName)} AS VARCHAR) AS ${quoteSqlIdentifier(MapLayerSpatialFeatureProperties.categoryValue)} FROM (${overlaySql}) AS "__avandar_lat_lng_category_source"`
    : overlaySql;
  return {
    type: "rows",
    sql,
    latitudeColumnName: coordinates.latitudeColumnName,
    longitudeColumnName: coordinates.longitudeColumnName,
  };
}
