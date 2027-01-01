import { describe, expect, it } from "vitest";
import { createLayerGeometryCache } from "@/views/GisApp/layers/createLayerGeometryCache/createLayerGeometryCache";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { makeLayerRender } from "@/views/GisApp/layers/useAvaMapRender/makeLayerRender";
import {
  makeSpreadLayerFixture,
  makeStackedCollection,
} from "./useAvaMapRender.fixtures";

describe("makeLayerRender fanned-out points", () => {
  it("draws fanned-out positions and keeps true coordinates for publishing", () => {
    const inputFeatures = makeStackedCollection();
    const beforeDraw = structuredClone(inputFeatures);
    const { layer, queryState } = makeSpreadLayerFixture(inputFeatures);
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
