import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import {
  createSpatialLayer,
  UNIT_SQUARE,
} from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

const { MapLayerData } =
  await import("@/views/GisApp/layers/MapLayerData/MapLayerData");

describe("MapLayerData.getQueryKeyFromMapLayer", () => {
  it("changes when the source changes", () => {
    const layer = MapLayer.makeEmpty("Cases");
    const withLimit = { ...layer, source: { ...layer.source, limit: 500 } };
    expect(MapLayerData.getQueryKeyFromMapLayer(layer)).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(withLimit),
    );
  });

  it("does not change when only symbology changes, so repaint skips refetch", () => {
    const layer = MapLayer.makeEmpty("Cases");
    const recolored = {
      ...layer,
      symbology: {
        ...layer.symbology,
        color: { type: "single" as const, color: "#ef4444" },
      },
    };
    expect(MapLayerData.getQueryKeyFromMapLayer(layer)).toEqual(
      MapLayerData.getQueryKeyFromMapLayer(recolored),
    );
  });

  it("changes when the time column changes", () => {
    const layer = MapLayer.makeEmpty("Cases");
    const withTimeColumn = {
      ...layer,
      timeColumn: uuid<QueryColumn.Id>(),
    };
    expect(MapLayerData.getQueryKeyFromMapLayer(layer)).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(withTimeColumn),
    );
  });

  it("changes when the overlay time range changes", () => {
    const layer = MapLayer.makeEmpty("Cases");
    const january = {
      start: "2026-01-01T00:00:00.000Z",
      end: "2026-01-31T23:59:59.000Z",
    };
    expect(
      MapLayerData.getQueryKeyFromMapLayer(layer, undefined, {
        aoi: undefined,
        timeRange: undefined,
      }),
    ).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(layer, undefined, {
        aoi: undefined,
        timeRange: january,
      }),
    );
  });

  it("changes when the overlay aoi changes", () => {
    const layer = MapLayer.makeEmpty("Cases");
    const aoi = UNIT_SQUARE;
    expect(
      MapLayerData.getQueryKeyFromMapLayer(layer, undefined, {
        aoi: undefined,
        timeRange: undefined,
      }),
    ).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(layer, undefined, {
        aoi,
        timeRange: undefined,
      }),
    );
  });

  it("changes a buffer key when the source overlay participation changes", () => {
    const source = createSpatialLayer();
    const buffer = MapLayer.withSensitivity(
      {
        ...MapLayer.createArea("Buffer"),
        geoBinding: {
          type: "bufferOfLayer",
          layerId: source.id,
          distanceMeters: 1000,
          distanceUnit: "m",
          labelColumn: undefined,
          dissolve: false,
        },
      },
      source.sensitivity,
    );
    const stack = [source, buffer];
    const sourceIgnoringAoi = { ...source, applyAoiFilter: false };

    expect(
      MapLayerData.getQueryKeyFromMapLayer(buffer, undefined, undefined, stack),
    ).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(buffer, undefined, undefined, [
        sourceIgnoringAoi,
        buffer,
      ]),
    );
  });
});

describe("MapLayerData.getQueryKeyFromMapLayer spatial filters", () => {
  it("changes when the filter layer's source changes", () => {
    const filterLayer = MapLayer.createArea("Buffer of Sites");
    const schools = {
      ...MapLayer.makeEmpty("Schools"),
      spatialFilter: { layerId: filterLayer.id },
    };
    const editedFilterLayer = {
      ...filterLayer,
      source: { ...filterLayer.source, limit: 10 },
    };

    expect(
      MapLayerData.getQueryKeyFromMapLayer(schools, undefined, undefined, [
        filterLayer,
        schools,
      ]),
    ).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(schools, undefined, undefined, [
        editedFilterLayer,
        schools,
      ]),
    );
  });

  it("changes when a layer further down the filter chain changes", () => {
    const zipCodes = MapLayer.createArea("ZIP codes");
    const sites = {
      ...MapLayer.createArea("Buffer of Sites"),
      spatialFilter: { layerId: zipCodes.id },
    };
    const schools = {
      ...MapLayer.makeEmpty("Schools"),
      spatialFilter: { layerId: sites.id },
    };
    const editedZipCodes = {
      ...zipCodes,
      source: { ...zipCodes.source, limit: 10 },
    };

    expect(
      MapLayerData.getQueryKeyFromMapLayer(schools, undefined, undefined, [
        zipCodes,
        sites,
        schools,
      ]),
    ).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(schools, undefined, undefined, [
        editedZipCodes,
        sites,
        schools,
      ]),
    );
  });

  it("leaves an unfiltered layer's key unchanged by other stacked layers", () => {
    const cases = MapLayer.makeEmpty("Cases");
    const zipCodes = MapLayer.createArea("ZIP codes");

    expect(
      MapLayerData.getQueryKeyFromMapLayer(cases, undefined, undefined, [
        zipCodes,
        cases,
      ]),
    ).toEqual(MapLayerData.getQueryKeyFromMapLayer(cases));
  });

  it("changes when the categorical color column changes, but not when only category colors or labels change", () => {
    const colA = uuid<QueryColumn.Id>();
    const colB = uuid<QueryColumn.Id>();
    const base = MapLayer.makeEmpty("Facilities");
    const layerA: MapLayer.T = {
      ...base,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: colA },
          categories: [{ value: "Clinic", color: "#0072b2", label: "" }],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const restyledA: MapLayer.T = {
      ...layerA,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: colA },
          categories: [
            { value: "Clinic", color: "#d55e00", label: "Health clinic" },
          ],
          other: { color: "#486581", label: "Rest" },
          noData: { color: "#ced4da", label: "Missing" },
        },
      },
    };
    const layerB: MapLayer.T = {
      ...layerA,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: colB },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };

    expect(MapLayerData.getQueryKeyFromMapLayer(layerA)).toEqual(
      MapLayerData.getQueryKeyFromMapLayer(restyledA),
    );
    expect(MapLayerData.getQueryKeyFromMapLayer(layerA)).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(layerB),
    );
  });

  it("changes when switching graduated <-> categorical on the same column or changing proportionalSymbol.value", () => {
    const colA = uuid<QueryColumn.Id>();
    const colB = uuid<QueryColumn.Id>();
    const base = MapLayer.makeEmpty("Facilities");
    const graduatedOnA: MapLayer.T = {
      ...base,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "graduated",
          value: { type: "queryColumn", column: colA },
          ramp: ["#eff3ff", "#08519c"],
          classification: { method: "quantile", classCount: 5 },
          normalization: undefined,
          noData: { color: "#ced4da", label: "" },
          classLabels: [],
        },
      },
    };
    const categoricalOnA: MapLayer.T = {
      ...base,
      symbology: {
        type: "circle",
        radius: MapLayer.defaultSymbolRadius,
        stroke: { width: 1, color: "#ffffff" },
        color: {
          type: "categorical",
          value: { type: "queryColumn", column: colA },
          categories: [],
          other: { color: "#969696", label: "" },
          noData: { color: "#ced4da", label: "" },
        },
      },
    };
    const proportionalA: MapLayer.T = {
      ...base,
      symbology: {
        type: "proportionalSymbol",
        value: colA,
        minRadius: 4,
        maxRadius: 24,
        scale: "sqrt",
        color: { type: "single", color: "#3b82f6" },
        stroke: { width: 1, color: "#ffffff" },
      },
    };
    const proportionalB: MapLayer.T = {
      ...base,
      symbology: {
        type: "proportionalSymbol",
        value: colB,
        minRadius: 4,
        maxRadius: 24,
        scale: "sqrt",
        color: { type: "single", color: "#3b82f6" },
        stroke: { width: 1, color: "#ffffff" },
      },
    };

    expect(MapLayerData.getQueryKeyFromMapLayer(graduatedOnA)).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(categoricalOnA),
    );
    expect(MapLayerData.getQueryKeyFromMapLayer(proportionalA)).not.toEqual(
      MapLayerData.getQueryKeyFromMapLayer(proportionalB),
    );
  });
});
