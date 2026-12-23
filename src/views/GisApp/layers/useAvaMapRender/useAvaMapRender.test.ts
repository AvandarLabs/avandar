// @vitest-environment happy-dom
import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { AvaMapConfigSchema } from "$/models/AvaMap/AvaMapConfig/AvaMapConfigSchema/AvaMapConfigSchema";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { MapLayerSpatialFeatureProperties } from "@/clients/maps/MapLayerSpatialQuery/MapLayerSpatialQuery.constants";
import { renderHook } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { PersistedLayerLegends } from "@/views/GisApp/layers/PersistedLayerLegends/PersistedLayerLegends";
import { useAvaMapRender } from "@/views/GisApp/layers/useAvaMapRender/useAvaMapRender";
import {
  makeReadyQueryState,
  POLYGON_COLLECTION,
} from "@/views/GisApp/layers/useAvaMapRender/useAvaMapRender.fixtures";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

/**
 * `useAvaMapRender` splices the annotation MapSpec at `annotationsZIndex`
 * and exposes annotation fill, line, and symbol ids for hit-testing.
 */

const ANNOTATION_LAYER_IDS = [
  "ava-map-annotations-fill",
  "ava-map-annotations-line",
  "ava-map-annotations-symbol",
] as const;

function _makeBoundFillLayer(): MapLayer.T {
  return {
    ...MapLayer.createArea("Districts"),
    geoBinding: {
      type: "geometryColumn",
      column: uuid<QueryColumn.Id>(),
      encoding: "geojson",
      family: "polygon",
      simplification: undefined,
      sourceCrs: undefined,
    },
  };
}

function _makeTextAnnotation(): AvaMapConfig.AnnotationFeature {
  return {
    id: uuid<AvaMapConfig.AnnotationFeatureId>(),
    kind: "text",
    geometry: { type: "Point", coordinates: [29.2, -1.7] },
    text: "Goma",
    sizePx: 14,
    color: "#3b82f6",
  };
}

function _makeMapConfig(options: {
  layer: MapLayer.T;
  annotations: AvaMapConfig.AnnotationLayer;
  annotationsZIndex: number;
}): AvaMapConfig.T {
  return {
    ...AvaMapConfig.makeEmpty(),
    layers: [options.layer],
    annotations: options.annotations,
    annotationsZIndex: options.annotationsZIndex,
  };
}

describe("useAvaMapRender annotations", () => {
  it("puts annotations below a data layer when annotationsZIndex is 0", () => {
    const layer = _makeBoundFillLayer();
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: _makeMapConfig({
          layer,
          annotations: { isVisible: true, features: [_makeTextAnnotation()] },
          annotationsZIndex: 0,
        }),
        layerQueryStates: new Map([
          [layer.id, makeReadyQueryState(POLYGON_COLLECTION)],
        ]),
      });
    });
    const layerIds = result.current.spec.layers.map(prop("id"));

    expect(layerIds.slice(0, 3)).toEqual([...ANNOTATION_LAYER_IDS]);
    expect(layerIds).toContain(MapLayerIds.toLayerId(layer.id));
    expect(layerIds.indexOf(MapLayerIds.toLayerId(layer.id))).toBeGreaterThan(
      layerIds.indexOf(ANNOTATION_LAYER_IDS[2]),
    );
  });

  it("includes annotation fill, line, and symbol ids when visible", () => {
    const layer = _makeBoundFillLayer();
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: _makeMapConfig({
          layer,
          annotations: { isVisible: true, features: [_makeTextAnnotation()] },
          annotationsZIndex: 1,
        }),
        layerQueryStates: new Map([
          [layer.id, makeReadyQueryState(POLYGON_COLLECTION)],
        ]),
      });
    });

    expect(result.current.interactiveLayerIds).toEqual(
      expect.arrayContaining([...ANNOTATION_LAYER_IDS]),
    );
  });

  it("omits annotation ids from hit-testing when the overlay is hidden", () => {
    const layer = _makeBoundFillLayer();
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: _makeMapConfig({
          layer,
          annotations: { isVisible: false, features: [_makeTextAnnotation()] },
          annotationsZIndex: 1,
        }),
        layerQueryStates: new Map([
          [layer.id, makeReadyQueryState(POLYGON_COLLECTION)],
        ]),
      });
    });

    const annotationLayers = result.current.spec.layers.filter((layerSpec) => {
      return ANNOTATION_LAYER_IDS.some((layerId) => {
        return layerId === layerSpec.id;
      });
    });

    expect(result.current.interactiveLayerIds).not.toEqual(
      expect.arrayContaining([...ANNOTATION_LAYER_IDS]),
    );
    expect(
      annotationLayers.every((layerSpec) => {
        return layerSpec.layout?.visibility === "none";
      }),
    ).toBe(true);
  });

  it("does not emit circle layers for aggregate-only fill with annotations", () => {
    const layer = MapLayer.withSensitivity(_makeBoundFillLayer(), {
      mode: "aggregateOnly",
      minCellCount: 5,
      minGeoLevel: "admin2",
    });
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: _makeMapConfig({
          layer,
          annotations: { isVisible: true, features: [_makeTextAnnotation()] },
          annotationsZIndex: 1,
        }),
        layerQueryStates: new Map([
          [layer.id, makeReadyQueryState(POLYGON_COLLECTION)],
        ]),
      });
    });

    expect(
      result.current.spec.layers.some((layerSpec) => {
        return layerSpec.type === "circle";
      }),
    ).toBe(false);
    expect(
      result.current.spec.layers.map((layerSpec) => {
        return layerSpec.type;
      }),
    ).toContain("symbol");
  });
});

function _makeValuedPolygon(value: number): GeoJSON.Feature {
  return {
    ...POLYGON_COLLECTION.features[0]!,
    id: value,
    properties: { [MapLayerSpatialFeatureProperties.value]: value },
  };
}

describe("useAvaMapRender classified values", () => {
  it("reports the lowest and highest classified value on the view state", () => {
    const boundLayer = _makeBoundFillLayer();
    const layer: MapLayer.T = {
      ...boundLayer,
      symbology: {
        ...MapLayer.createDefaultFillSymbology(),
        color: {
          type: "graduated",
          value: {
            type: "areaAggregation",
            outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
          },
          ramp: ["#d7301f", "#d9d9d9"],
          classification: { method: "manual", breaks: [0.95] },
          normalization: undefined,
          noData: { color: "#ced4da", label: "" },
          classLabels: [undefined, undefined],
        },
      },
    };
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: _makeMapConfig({
          layer,
          annotations: { isVisible: true, features: [] },
          annotationsZIndex: 0,
        }),
        layerQueryStates: new Map([
          [
            layer.id,
            makeReadyQueryState({
              type: "FeatureCollection",
              features: [_makeValuedPolygon(0.97), _makeValuedPolygon(0.82)],
            }),
          ],
        ]),
      });
    });

    expect(
      result.current.layerViewStates.get(layer.id)?.classifiedValueDomain,
    ).toEqual([0.82, 0.97]);
  });

  it("derives a categorical legend that the saved map config accepts", () => {
    const boundLayer = _makeBoundFillLayer();
    const layer: MapLayer.T = {
      ...boundLayer,
      symbology: {
        ...MapLayer.createDefaultFillSymbology(),
        color: {
          type: "categorical",
          value: {
            type: "areaAggregation",
            outputValueId: uuid<MapLayer.AreaAggregationOutputId>(),
          },
          categories: [{ value: "0.97", color: "#d7301f", label: "High" }],
          other: { color: "#d9d9d9", label: "Other" },
          noData: { color: "#ced4da", label: "No data" },
        },
      },
    };
    const mapConfig = _makeMapConfig({
      layer,
      annotations: { isVisible: true, features: [] },
      annotationsZIndex: 0,
    });
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig,
        layerQueryStates: new Map([
          [
            layer.id,
            makeReadyQueryState({
              type: "FeatureCollection",
              features: [_makeValuedPolygon(0.97), _makeValuedPolygon(0.82)],
            }),
          ],
        ]),
      });
    });

    const configWithLegend = PersistedLayerLegends.withLegendUpdates({
      mapConfig,
      legendUpdates: result.current.legendUpdates,
    });
    expect(configWithLegend.layers[0]?.legend.entries).toHaveLength(2);
    expect(() => {
      return AvaMapConfigSchema.toJson(configWithLegend);
    }).not.toThrow();
  });
});

describe("useAvaMapRender aggregation state", () => {
  it.each([
    {
      state: "before the layer's data loads",
      data: undefined,
      expected: undefined,
    },
    {
      state: "once unaggregated data loads",
      data: makeReadyQueryState(POLYGON_COLLECTION).data,
      expected: false,
    },
  ])("reports isAggregated as $expected $state", ({ data, expected }) => {
    const layer = _makeBoundFillLayer();
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: _makeMapConfig({
          layer,
          annotations: { isVisible: false, features: [] },
          annotationsZIndex: 0,
        }),
        layerQueryStates: new Map([
          [layer.id, { ...makeReadyQueryState(POLYGON_COLLECTION), data }],
        ]),
      });
    });

    expect(result.current.layerViewStates.get(layer.id)?.isAggregated).toBe(
      expected,
    );
  });
});

describe("useAvaMapRender snapshot layers", () => {
  it("draws a snapshot's points where the snapshot put them", () => {
    const layer = MapLayer.withSensitivity(createQueryableLayer(), {
      mode: "jitter",
      radiusMeters: 500,
    });
    const snapshotGeometry: GeoJSON.Point = {
      type: "Point",
      coordinates: [-73.9812, 40.7514],
    };
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: {
          ...AvaMapConfig.makeEmpty(),
          layers: [layer],
        },
        layerQueryStates: new Map([
          [
            layer.id,
            {
              data: {
                type: "snapshot",
                featureCollection: {
                  type: "FeatureCollection",
                  features: [
                    {
                      type: "Feature",
                      id: 0,
                      geometry: snapshotGeometry,
                      properties: {},
                    },
                  ],
                },
                aggregation: undefined,
              },
              isLoading: false,
              isRefreshing: false,
              error: undefined,
              refetch: () => {
                return undefined;
              },
            },
          ],
        ]),
      });
    });

    const source =
      result.current.spec.sources[MapLayerIds.toSourceId(layer.id)];
    expect(source?.data.features[0]?.geometry).toEqual(snapshotGeometry);
  });

  it("reports the category value name of only the layers whose data has one", () => {
    const [computed, plain] = [createQueryableLayer(), createQueryableLayer()];
    const state = makeReadyQueryState(POLYGON_COLLECTION);
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [computed, plain] },
        layerQueryStates: new Map([
          [
            computed.id,
            { ...state, data: { ...state.data!, categoryValueName: "kind" } },
          ],
          [plain.id, state],
        ]),
      });
    });

    expect([...result.current.categoryValueNames]).toEqual([
      [computed.id, "kind"],
    ]);
  });
});
