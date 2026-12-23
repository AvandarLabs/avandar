import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import { structuredQueryToSql } from "$/models/queries/StructuredQuery/structuredQueryToSql/structuredQueryToSql";
import { createGeometryLayerFixture } from "../compileMapLayerSpatialQuery/__tests__/compileMapLayerSpatialQuery.fixtures";
import { compileLatLngLayerSourceSql } from "./compileLatLngLayerSourceSql";

/** The geometry fixture rebound as latitude and longitude columns. */
function _createLatLngLayer(): MapLayer.T {
  const { layer } = createGeometryLayerFixture();
  const [latitude, longitude] = layer.source.queryColumns;
  return {
    ...layer,
    sensitivity: { mode: "exact" },
    geoBinding: {
      type: "latLngColumns",
      latitude: latitude!.id,
      longitude: longitude!.id,
    },
  };
}

/** The lat/lng layer colored by the categories of a BIGINT column. */
function _createBigIntColoredLayer(): MapLayer.T {
  const layer = _createLatLngLayer();
  const template = layer.source.queryColumns[1]!;
  const tier = {
    ...template,
    id: uuid<QueryColumn.Id>(),
    baseColumn: { ...template.baseColumn, name: "tier", dataType: "bigint" },
  } as QueryColumn.T;
  return {
    ...layer,
    source: {
      ...layer.source,
      queryColumns: [...layer.source.queryColumns, tier],
    },
    symbology: {
      type: "circle",
      radius: MapLayer.defaultSymbolRadius,
      stroke: { width: 1, color: "#ffffff" },
      color: {
        type: "categorical",
        value: { type: "queryColumn", column: tier.id },
        categories: [],
        other: { color: "#969696", label: "" },
        noData: { color: "#ced4da", label: "" },
      },
    },
  } as MapLayer.T;
}

function _compile(
  layer: MapLayer.T,
): ReturnType<typeof compileLatLngLayerSourceSql> {
  return compileLatLngLayerSourceSql({
    layer,
    overlay: { aoi: undefined, timeRange: undefined },
    spatialFilterEnvelopeSql: undefined,
  });
}

describe("compileLatLngLayerSourceSql", () => {
  it("returns the layer's rows and the names of its coordinate columns", () => {
    const layer = _createLatLngLayer();

    const source = compileLatLngLayerSourceSql({
      layer,
      overlay: { aoi: undefined, timeRange: undefined },
      spatialFilterEnvelopeSql: undefined,
    });

    expect(source).toEqual({
      type: "rows",
      sql: structuredQueryToSql(layer.source),
      latitudeColumnName: 'shape"; DROP TABLE maps; --',
      longitudeColumnName: "label",
    });
  });

  it("reports no category value name for a layer whose colors need none computed", () => {
    expect(_compile(_createLatLngLayer())?.categoryValueName).toBeUndefined();
  });

  it("gives the computed category value a name no source column has in any letter case", () => {
    const layer = _createBigIntColoredLayer();
    const usualName = _compile(layer)!.categoryValueName!;
    const lookalikes = [usualName.toUpperCase(), `${usualName}_2`].map(
      (name) => {
        const template = layer.source.queryColumns[1]!;
        return {
          ...template,
          id: uuid<QueryColumn.Id>(),
          baseColumn: { ...template.baseColumn, name },
        } as QueryColumn.T;
      },
    );
    const queryColumns = [...layer.source.queryColumns, ...lookalikes];

    const source = _compile({
      ...layer,
      source: { ...layer.source, queryColumns },
    } as MapLayer.T)!;

    expect(source.sql).toContain(`AS "${source.categoryValueName}"`);
    expect(
      queryColumns.map((column) => {
        return QueryColumn.getDerivedColumnName(column).toLowerCase();
      }),
    ).not.toContain(source.categoryValueName!.toLowerCase());
  });

  it("returns nothing when a coordinate column is not in the query", () => {
    const layer: MapLayer.T = {
      ..._createLatLngLayer(),
      sensitivity: { mode: "exact" },
      geoBinding: {
        type: "latLngColumns",
        latitude: uuid<QueryColumn.Id>(),
        longitude: uuid<QueryColumn.Id>(),
      },
    };

    expect(
      compileLatLngLayerSourceSql({
        layer,
        overlay: { aoi: undefined, timeRange: undefined },
        spatialFilterEnvelopeSql: undefined,
      }),
    ).toBeUndefined();
  });
});
