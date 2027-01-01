// @vitest-environment happy-dom
/** Which MapLibre layers useGisApp asks the canvas to hit-test. */
import { describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { renderHook, TestProviders } from "@/test-utils";
import { CLUSTER_AUTO_THRESHOLD } from "@/views/GisApp/layers/makeMapSpecFromLayerSpecs/makeLayerSpecFromMapLayer/makeLayerSpecFromMapLayer.constants";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { createAvaMap, gisAppMocks, useGisApp } from "./useGisApp.fixtures";

describe("useGisApp canvas hit testing", () => {
  it("includes the unclustered layer ID for an auto-clustered Circle layer in canvas hit testing", () => {
    const layer: MapLayer.T = {
      ...MapLayer.makeEmpty("Cases"),
      geoBinding: {
        type: "latLngColumns",
        latitude: uuid(),
        longitude: uuid(),
      },
    };
    const queryStates = new Map([
      [
        layer.id,
        {
          data: {
            type: "snapshot",
            aggregation: undefined,
            featureCollection: {
              type: "FeatureCollection",
              features: Array.from(
                { length: CLUSTER_AUTO_THRESHOLD + 1 },
                (_, id) => {
                  return {
                    type: "Feature",
                    id,
                    geometry: { type: "Point", coordinates: [0, 0] },
                    properties: {},
                  };
                },
              ),
            },
          },
          isLoading: false,
          isRefreshing: false,
          error: undefined,
          refetch: vi.fn(),
        },
      ],
    ]);
    gisAppMocks.useMapLayersDataMock.mockReturnValue(queryStates);
    const avaMap = createAvaMap({
      ...AvaMapConfig.makeEmpty(),
      layers: [layer],
    });

    renderHook(
      () => {
        return useGisApp(avaMap, "map-salt");
      },
      { wrapper: TestProviders },
    );

    expect(gisAppMocks.mapCanvasState.interactiveLayerIds).toContain(
      MapLayerIds.getUnclusteredLayerIdFromLayerId(layer.id),
    );
  });
});
