import { describe, expect, it } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { makeExportMapSpec } from "@/views/GisApp/export/makeExportMapSpec/makeExportMapSpec";
import { makeLayerSpecFromMapLayer } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer";
import { CLUSTER_MAX_ZOOM } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer.constants";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";

/** Two rows at the Empire State Building, a public landmark. */
const STACKED_POINTS: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [0, 1].map((featureId): GeoJSON.Feature => {
    return {
      type: "Feature",
      id: featureId,
      geometry: { type: "Point", coordinates: [-73.9857, 40.7484] },
      properties: { case_id: `case-${featureId}` },
    };
  }),
};

describe("makeExportMapSpec fanned-out points", () => {
  it("keeps a clustered layer's spread source and both zoom ranges", () => {
    const layer: MapLayer.T = {
      ...MapLayer.makeEmpty("Cases"),
      spreadsStackedPoints: true,
      symbology: {
        type: "cluster",
        radiusPx: MapLayer.defaultClusterRadiusPx,
        color: { type: "single", color: "#3b82f6" },
        stroke: { width: 1, color: "#ffffff" },
      },
    };
    const inputFeatures = structuredClone(STACKED_POINTS);
    const beforeDraw = structuredClone(inputFeatures);
    const screenSpec = makeLayerSpecFromMapLayer({
      layer,
      featureCollection: inputFeatures,
      stats: { valueDomain: undefined },
    });

    const exportSpec = makeExportMapSpec({
      spec: screenSpec,
      annotations: { isVisible: true, features: [] },
    });
    const findLayer = (layerId: string) => {
      return exportSpec.layers.find((layerSpec) => {
        return layerSpec.id === layerId;
      });
    };

    expect(exportSpec.sources[MapLayerIds.toSourceId(layer.id)]?.data).toEqual(
      beforeDraw,
    );
    expect(exportSpec.sources[MapLayerIds.toSpreadSourceId(layer.id)]).toEqual(
      screenSpec.sources[MapLayerIds.toSpreadSourceId(layer.id)],
    );
    expect(
      exportSpec.sources[MapLayerIds.toSpreadSourceId(layer.id)]?.data,
    ).not.toEqual(beforeDraw);
    expect(
      findLayer(MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id))
        ?.maxzoom,
    ).toBe(CLUSTER_MAX_ZOOM + 1);
    expect(
      findLayer(MapLayerIds.getSpreadLayerIdFromLayerId(layer.id))?.minzoom,
    ).toBe(CLUSTER_MAX_ZOOM + 1);
    expect(inputFeatures).toEqual(beforeDraw);
  });
});
