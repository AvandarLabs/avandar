import { prop } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import { uuid } from "$/lib/uuid";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { EMPTY_STATS } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/__tests__/makeLayerSpecFromMapLayer.fixtures";
import { makeLayerSpecFromMapLayer } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer";
import {
  CLUSTER_AUTO_THRESHOLD,
  CLUSTER_MAX_ZOOM,
} from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer.constants";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { spreadStackedPoints } from "@/views/GisApp/layers/spreadStackedPoints/spreadStackedPoints";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";

/** The Empire State Building, a public landmark. */
const LANDMARK: GeoJSON.Position = [-73.9857, 40.7484];

function _makeStackedCollection(count: number): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: Array.from({ length: count }, (_, featureId): GeoJSON.Feature => {
      return {
        type: "Feature",
        id: featureId,
        geometry: { type: "Point", coordinates: [...LANDMARK] },
        properties: { case_id: `case-${featureId}` },
      };
    }),
  };
}

function _makeCircleLayer(
  spreadsStackedPoints: boolean | undefined,
): MapLayer.Standard {
  return { ...MapLayer.makeEmpty("Cases"), spreadsStackedPoints };
}

function _makeClusterLayer(): MapLayer.T {
  return {
    ...MapLayer.makeEmpty("Cases"),
    spreadsStackedPoints: true,
    symbology: {
      type: "cluster",
      radiusPx: MapLayer.defaultClusterRadiusPx,
      color: { type: "single", color: "#3b82f6" },
      stroke: { width: 1, color: "#ffffff" },
    },
  };
}

function _getSourceData(
  options: Readonly<{
    spec: ReturnType<typeof makeLayerSpecFromMapLayer>;
    layer: MapLayer.T;
  }>,
): GeoJSON.FeatureCollection | undefined {
  return options.spec.sources[MapLayerIds.toSourceId(options.layer.id)]?.data;
}

describe("makeLayerSpecFromMapLayer spread stacked points", () => {
  it("draws a stack fanned out when the layer spreads stacked points", () => {
    const featureCollection = _makeStackedCollection(3);
    const layer = _makeCircleLayer(true);
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: EMPTY_STATS,
    });

    expect(_getSourceData({ spec, layer })).toEqual(
      spreadStackedPoints({
        featureCollection,
        symbolRadiusPx: MapLayer.defaultSymbolRadius,
      }),
    );
    expect(_getSourceData({ spec, layer })).not.toEqual(featureCollection);
  });

  it.each([false, undefined])(
    "draws a stack at its true position when the choice is %s",
    (spreadsStackedPoints) => {
      const featureCollection = _makeStackedCollection(3);
      const layer = _makeCircleLayer(spreadsStackedPoints);
      const spec = makeLayerSpecFromMapLayer({
        layer,
        featureCollection,
        stats: EMPTY_STATS,
      });

      expect(_getSourceData({ spec, layer })).toBe(featureCollection);
    },
  );

  it("leaves an aggregate-only layer's features where they are", () => {
    const featureCollection = _makeStackedCollection(3);
    const layer = MapLayer.withSensitivity(
      { ...MapLayer.createArea("Districts"), spreadsStackedPoints: true },
      { mode: "aggregateOnly", minCellCount: 5, minGeoLevel: "admin2" },
    );
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: EMPTY_STATS,
    });

    expect(_getSourceData({ spec, layer })).toBe(featureCollection);
  });

  it("leaves cells DuckDB already aggregated where they are", () => {
    const featureCollection = _makeStackedCollection(3);
    const layer = _makeCircleLayer(true);
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: EMPTY_STATS,
      isAggregated: true,
    });

    expect(_getSourceData({ spec, layer })).toBe(featureCollection);
  });

  it.each([
    ["unclustered", _makeCircleLayer(true)],
    ["clustered", _makeClusterLayer()],
  ])("never modifies the %s layer's input features", (_, layer) => {
    const inputFeatures = _makeStackedCollection(3);
    const beforeDraw = structuredClone(inputFeatures);

    makeLayerSpecFromMapLayer({
      layer,
      featureCollection: inputFeatures,
      stats: EMPTY_STATS,
    });

    expect(inputFeatures).toEqual(beforeDraw);
  });

  it.each([
    [CLUSTER_MAX_ZOOM, "unclustered"],
    [CLUSTER_MAX_ZOOM + 0.9, "unclustered"],
    [CLUSTER_MAX_ZOOM + 1, "spread"],
    [CLUSTER_MAX_ZOOM + 4, "spread"],
  ])("draws a clustered stack's lone points once at zoom %s", (zoom, drawn) => {
    const layer = _makeClusterLayer();
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection: _makeStackedCollection(3),
      stats: EMPTY_STATS,
    });
    const layerIds = {
      unclustered: MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id),
      spread: MapLayerIds.getSpreadLayerIdFromLayerId(layer.id),
    };
    const visibleIds = spec.layers
      .filter((layerSpec) => {
        return (
          Object.values(layerIds).includes(layerSpec.id) &&
          zoom >= (layerSpec.minzoom ?? 0) &&
          zoom < (layerSpec.maxzoom ?? 24)
        );
      })
      .map(prop("id"));

    expect(visibleIds).toEqual([layerIds[drawn as keyof typeof layerIds]]);
  });

  it("clusters true positions and draws the fan-out only past the cluster zoom", () => {
    const featureCollection = _makeStackedCollection(3);
    const layer = _makeClusterLayer();
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: EMPTY_STATS,
    });
    const unclusteredLayerId = MapLayerIds.getUnclusteredLayerIdFromLayerId(
      layer.id,
    );
    const spreadLayerId = MapLayerIds.getSpreadLayerIdFromLayerId(layer.id);
    const unclusteredLayer = spec.layers.find((layerSpec) => {
      return layerSpec.id === unclusteredLayerId;
    });
    const spreadLayer = spec.layers.find((layerSpec) => {
      return layerSpec.id === spreadLayerId;
    });

    expect(spec.sources[MapLayerIds.toSourceId(layer.id)]).toMatchObject({
      cluster: true,
      clusterMaxZoom: CLUSTER_MAX_ZOOM,
    });
    expect(_getSourceData({ spec, layer })).toBe(featureCollection);
    expect(spec.sources[MapLayerIds.toSpreadSourceId(layer.id)]).toEqual({
      type: "geojson",
      data: spreadStackedPoints({
        featureCollection,
        symbolRadiusPx: MapLayer.defaultSymbolRadius,
      }),
    });
    expect(spec.layers.map(prop("id")).slice(-2)).toEqual([
      unclusteredLayerId,
      spreadLayerId,
    ]);
    expect(unclusteredLayer?.maxzoom).toBe(CLUSTER_MAX_ZOOM + 1);
    expect(spreadLayer).toMatchObject({
      type: "circle",
      source: MapLayerIds.toSpreadSourceId(layer.id),
      minzoom: CLUSTER_MAX_ZOOM + 1,
    });
    expect(spreadLayer?.filter).toBeUndefined();
    expect(spreadLayer?.paint).toEqual(unclusteredLayer?.paint);
  });

  it("fans out a circle layer that auto-clusters, using its own radius", () => {
    const featureCollection = _makeStackedCollection(
      CLUSTER_AUTO_THRESHOLD + 1,
    );
    const base = _makeCircleLayer(true);
    if (base.symbology.type !== "circle") {
      throw new Error("Expected circle symbology");
    }
    const layer: MapLayer.Standard = {
      ...base,
      symbology: { ...base.symbology, radius: 9 },
    };
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: EMPTY_STATS,
    });

    expect(spec.sources[MapLayerIds.toSourceId(layer.id)]).toMatchObject({
      cluster: true,
    });
    expect(_getSourceData({ spec, layer })).toBe(featureCollection);
    expect(spec.sources[MapLayerIds.toSpreadSourceId(layer.id)]?.data).toEqual(
      spreadStackedPoints({ featureCollection, symbolRadiusPx: 9 }),
    );
    expect(spec.layers.map(prop("id"))).toContain(
      MapLayerIds.getSpreadLayerIdFromLayerId(layer.id),
    );
  });

  it("spaces a proportional symbol layer's fan-out by its largest radius", () => {
    const featureCollection = _makeStackedCollection(3);
    const layer: MapLayer.Standard = {
      ..._makeCircleLayer(true),
      symbology: {
        type: "proportionalSymbol",
        value: uuid<QueryColumn.Id>(),
        minRadius: 4,
        maxRadius: 24,
        scale: "sqrt",
        color: { type: "single", color: "#ef4444" },
        stroke: { width: 1, color: "#ffffff" },
      },
    };
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: { valueDomain: [0, 100] },
      valueColumnName: "cases",
    });

    expect(_getSourceData({ spec, layer })).toEqual(
      spreadStackedPoints({ featureCollection, symbolRadiusPx: 24 }),
    );
  });

  it("adds no fan-out to a clustered layer whose points are all apart", () => {
    const featureCollection: GeoJSON.FeatureCollection = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          id: 0,
          geometry: { type: "Point", coordinates: [...LANDMARK] },
          properties: {},
        },
      ],
    };
    const layer = _makeClusterLayer();
    const spec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection,
      stats: EMPTY_STATS,
    });

    expect(
      spec.sources[MapLayerIds.toSpreadSourceId(layer.id)],
    ).toBeUndefined();
    expect(spec.layers).toHaveLength(3);
    expect(
      spec.layers.find((layerSpec) => {
        return (
          layerSpec.id ===
          MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id)
        );
      })?.maxzoom,
    ).toBeUndefined();
  });
});
