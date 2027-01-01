// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { renderHook } from "@/test-utils";
import { createLayerGeometryCache } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { makeLayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import { useAvaMapRender } from "@/views/GisApp/layers/useAvaMapRender/useAvaMapRender";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayerQueryState } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData";

/** The Empire State Building, a public landmark. */
const LANDMARK: GeoJSON.Position = [-73.9857, 40.7484];

function _makeStackedCollection(): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: [0, 1].map((featureId): GeoJSON.Feature => {
      return {
        type: "Feature",
        id: featureId,
        geometry: { type: "Point", coordinates: [...LANDMARK] },
        properties: { case_id: `case-${featureId}` },
      };
    }),
  };
}

/** Renders a clustered layer that spreads a snapshot of two stacked points. */
function _renderStackedLayer(inputFeatures: GeoJSON.FeatureCollection) {
  const layer: MapLayer.T = {
    ...createQueryableLayer(),
    spreadsStackedPoints: true,
    symbology: {
      type: "cluster",
      radiusPx: MapLayer.defaultClusterRadiusPx,
      color: { type: "single", color: "#3b82f6" },
      stroke: { width: 1, color: "#ffffff" },
    },
  };
  const queryState: MapLayerQueryState = {
    data: {
      type: "snapshot",
      featureCollection: inputFeatures,
      aggregation: undefined,
    },
    isLoading: false,
    isRefreshing: false,
    error: undefined,
    refetch: () => {
      return undefined;
    },
  };
  const { result } = renderHook(() => {
    return useAvaMapRender({
      jitterSalt: "test-map-salt",
      mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
      layerQueryStates: new Map([[layer.id, queryState]]),
    });
  });
  return { layer, queryState, result };
}

describe("useAvaMapRender fanned-out points", () => {
  it("makes a clustered layer's fanned-out points clickable", () => {
    const { layer, result } = _renderStackedLayer(_makeStackedCollection());

    expect(result.current.interactiveLayerIds).toContain(
      MapLayerIds.getSpreadLayerIdFromLayerId(layer.id),
    );
  });

  it("keeps true positions in the layer's features, which publishing reads", () => {
    const inputFeatures = _makeStackedCollection();
    const beforeDraw = structuredClone(inputFeatures);
    const { layer, queryState } = _renderStackedLayer(inputFeatures);
    const layerRender = makeLayerRender({
      layer,
      layerQueryStates: new Map([[layer.id, queryState]]),
      geometryCache: createLayerGeometryCache(),
      jitterSalt: "test-map-salt",
    });
    const drawn =
      layerRender.layerSpec?.sources[MapLayerIds.toSpreadSourceId(layer.id)];

    expect(drawn?.data).toBeDefined();
    expect(drawn?.data).not.toEqual(beforeDraw);
    expect(layerRender.featureCollection).toEqual(beforeDraw);
    expect(inputFeatures).toEqual(beforeDraw);
  });
});
