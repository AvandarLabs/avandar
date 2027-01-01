// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { renderHook } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { useAvaMapRender } from "@/views/GisApp/layers/useAvaMapRender/useAvaMapRender";
import {
  makeSpreadLayerFixture,
  makeStackedCollection,
} from "./useAvaMapRender.fixtures";

describe("useAvaMapRender fanned-out points", () => {
  it("includes the clustered spread layer in interactive layer IDs while preserving input features", () => {
    const inputFeatures = makeStackedCollection();
    const beforeDraw = structuredClone(inputFeatures);
    const { layer, queryState } = makeSpreadLayerFixture(inputFeatures);
    const { result } = renderHook(() => {
      return useAvaMapRender({
        jitterSalt: "test-map-salt",
        mapConfig: { ...AvaMapConfig.makeEmpty(), layers: [layer] },
        layerQueryStates: new Map([[layer.id, queryState]]),
      });
    });

    expect(result.current.interactiveLayerIds).toContain(
      MapLayerIds.getSpreadLayerIdFromLayerId(layer.id),
    );
    expect(inputFeatures).toEqual(beforeDraw);
  });
});
