// @vitest-environment happy-dom
/** useGisApp opens layer settings for created or clicked annotations. */
import { beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, TestProviders } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { makeTextAnnotationFeature } from "@/views/GisApp/tools/makeAnnotationFeatureHelpers";
import { createAvaMap, gisAppMocks, useGisApp } from "./useGisApp.fixtures";

describe("useGisApp annotation inspector", () => {
  beforeEach(() => {
    gisAppMocks.placesState.placesDatasetIds = new Set();
    gisAppMocks.placesState.datasetColumns = [];
    gisAppMocks.expandPanelMock.mockReset();
    gisAppMocks.mapCanvasState.lastCreatedAnnotationId = undefined;
  });

  it("opens layer settings when a new annotation is created", () => {
    const feature = makeTextAnnotationFeature([10, 10], "Goma");
    const { result, rerender } = renderHook(
      () => {
        return useGisApp(createAvaMap(), "map-salt");
      },
      { wrapper: TestProviders },
    );

    expect(gisAppMocks.expandPanelMock).not.toHaveBeenCalled();
    expect(result.current.layerPanelPage).toBe("list");

    gisAppMocks.mapCanvasState.lastCreatedAnnotationId = feature.id;
    rerender();

    expect(gisAppMocks.expandPanelMock).toHaveBeenCalledWith("layers");
    expect(result.current.layerPanelPage).toBe("settings");
  });

  it("opens layer settings when an annotation feature is clicked on the map", () => {
    const feature = makeTextAnnotationFeature([10, 10], "Goma");
    const { result } = renderHook(
      () => {
        return useGisApp(createAvaMap(), "map-salt");
      },
      { wrapper: TestProviders },
    );

    act(() => {
      result.current.onMapFeatureClick(
        {
          type: "Feature",
          properties: { id: feature.id },
          geometry: {
            type: "Point",
            coordinates: [10, 10],
          },
        },
        MapLayerIds.annotationSymbolLayer,
      );
    });

    expect(gisAppMocks.expandPanelMock).toHaveBeenCalledWith("layers");
    expect(result.current.layerPanelPage).toBe("settings");
    expect(result.current.selectedAnnotationFeatureId).toBe(feature.id);
    expect(result.current.isAnnotationRowSelected).toBe(true);
  });
});
