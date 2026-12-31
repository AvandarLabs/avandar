import { describe, expect, it } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { makeLayerSpecFromMapLayer } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer";
import { CLUSTER_AUTO_THRESHOLD } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer.constants";
import { getEditorInteractiveLayerIds } from "@/views/GisApp/useGisApp/getEditorInteractiveLayerIds/getEditorInteractiveLayerIds";
import type { MapSpec } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/MapSpec.types";

const layer = MapLayer.makeEmpty("Cases");
const clusteredSpec = makeLayerSpecFromMapLayer({
  layer,
  featureCollection: {
    type: "FeatureCollection",
    features: Array.from({ length: CLUSTER_AUTO_THRESHOLD + 1 }, (_, id) => {
      return {
        type: "Feature" as const,
        id,
        geometry: { type: "Point" as const, coordinates: [0, 0] },
        properties: {},
      };
    }),
  },
  stats: { valueDomain: undefined },
});
const base = MapLayerIds.toLayerId(layer.id);
const lone = MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id);
const annotation = MapLayerIds.annotationFillLayer;

function getIds(
  interactiveLayerIds: readonly string[],
  spec: MapSpec = clusteredSpec,
): string[] {
  return getEditorInteractiveLayerIds({
    layers: [layer],
    interactiveLayerIds,
    spec,
  });
}

describe("getEditorInteractiveLayerIds", () => {
  it("includes the drawn lone-point ID once for an interactive Circle owner", () => {
    expect(getIds([base, annotation])).toEqual([base, annotation, lone]);
    expect(getIds([base, lone])).toEqual([base, lone]);
  });

  it("adds no lone-point ID when the owner is not interactive", () => {
    expect(getIds([annotation])).toEqual([annotation]);
  });

  it("adds no lone-point ID when the spec does not draw it", () => {
    expect(getIds([base], { sources: {}, layers: [] })).toEqual([base]);
  });
});
