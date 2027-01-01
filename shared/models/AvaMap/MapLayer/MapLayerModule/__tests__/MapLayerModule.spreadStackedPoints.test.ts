import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid.ts";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer.ts";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn.ts";

/** A lat/lng binding whose columns the helpers never read. */
const LAT_LNG_BINDING: MapLayer.GeoBinding = {
  type: "latLngColumns",
  latitude: uuid<QueryColumn.Id>(),
  longitude: uuid<QueryColumn.Id>(),
};

/** A circle layer drawn from lat/lng columns. */
function _makePointLayer(): MapLayer.Standard {
  return { ...MapLayer.makeEmpty("Cases"), geoBinding: LAT_LNG_BINDING };
}

describe("MapLayer.getSpreadsStackedPoints", () => {
  it.each([
    { choice: undefined, isDatasetLocated: true, expected: true },
    { choice: undefined, isDatasetLocated: false, expected: false },
    { choice: false, isDatasetLocated: true, expected: false },
    { choice: false, isDatasetLocated: false, expected: false },
    { choice: true, isDatasetLocated: true, expected: true },
    { choice: true, isDatasetLocated: false, expected: true },
  ])(
    "is $expected when the author chose $choice and isDatasetLocated is $isDatasetLocated",
    ({ choice, isDatasetLocated, expected }) => {
      const layer = { ..._makePointLayer(), spreadsStackedPoints: choice };

      expect(
        MapLayer.getSpreadsStackedPoints({ layer, isDatasetLocated }),
      ).toBe(expected);
    },
  );
});

describe("MapLayer.canSpreadStackedPoints", () => {
  it("allows a circle layer drawn from lat/lng columns", () => {
    expect(MapLayer.canSpreadStackedPoints(_makePointLayer())).toBe(true);
  });

  it("allows a jittered layer, which still draws one point per row", () => {
    const layer = MapLayer.withSensitivity(_makePointLayer(), {
      mode: "jitter",
      radiusMeters: 500,
    });

    expect(MapLayer.canSpreadStackedPoints(layer)).toBe(true);
  });

  it("allows a circle layer drawn from a point geometry column", () => {
    const layer: MapLayer.T = {
      ...MapLayer.makeEmpty("Cases"),
      geoBinding: {
        type: "geometryColumn",
        column: uuid<QueryColumn.Id>(),
        encoding: "geojson",
        family: "point",
        simplification: undefined,
        sourceCrs: undefined,
      },
    };

    expect(MapLayer.canSpreadStackedPoints(layer)).toBe(true);
  });

  it("allows a proportional symbol layer", () => {
    const layer: MapLayer.Standard = {
      ..._makePointLayer(),
      symbology: {
        type: "proportionalSymbol",
        value: uuid<QueryColumn.Id>(),
        minRadius: MapLayer.defaultMinSymbolRadius,
        maxRadius: MapLayer.defaultMaxSymbolRadius,
        scale: "sqrt",
        color: { type: "single", color: "#3b82f6" },
        stroke: { width: 1, color: "#ffffff" },
      },
    };

    expect(MapLayer.canSpreadStackedPoints(layer)).toBe(true);
  });

  it("allows a cluster layer drawn from lat/lng columns", () => {
    const layer: MapLayer.Standard = {
      ..._makePointLayer(),
      symbology: {
        type: "cluster",
        radiusPx: MapLayer.defaultClusterRadiusPx,
        color: { type: "single", color: "#3b82f6" },
        stroke: { width: 1, color: "#ffffff" },
      },
    };

    expect(MapLayer.canSpreadStackedPoints(layer)).toBe(true);
  });

  it("refuses a heatmap, which draws no marks", () => {
    const layer: MapLayer.Standard = {
      ..._makePointLayer(),
      symbology: {
        type: "heatmap",
        radiusPx: MapLayer.defaultHeatmapRadiusPx,
        weight: undefined,
        ramp: MapLayer.defaultHeatmapRamp,
      },
    };

    expect(MapLayer.canSpreadStackedPoints(layer)).toBe(false);
  });

  it("refuses a layer with no geometry bound yet", () => {
    expect(MapLayer.canSpreadStackedPoints(MapLayer.makeEmpty("Cases"))).toBe(
      false,
    );
  });

  it("refuses a layer drawn as areas", () => {
    const layer: MapLayer.T = {
      ...MapLayer.createArea("Districts"),
      geoBinding: LAT_LNG_BINDING,
    };

    expect(MapLayer.canSpreadStackedPoints(layer)).toBe(false);
  });

  it("refuses an aggregate-only layer", () => {
    const layer = MapLayer.withSensitivity(_makePointLayer(), {
      mode: "aggregateOnly",
      minCellCount: 5,
      minGeoLevel: "admin2",
    });

    expect(MapLayer.canSpreadStackedPoints(layer)).toBe(false);
  });
});
