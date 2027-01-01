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
  it("includes the clustered layer's fanned-out points in interactive layer IDs", () => {
    const { layer, queryState } = makeSpreadLayerFixture(
      makeStackedCollection(),
    );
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
  });
});
