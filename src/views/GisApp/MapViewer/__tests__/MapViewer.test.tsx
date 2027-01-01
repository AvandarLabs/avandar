import { act } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { fireEvent, render, screen, within } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import { LiveMapViewerContent } from "@/views/GisApp/MapViewer/LiveMapViewerContent";
import {
  MAP_VIEWER_DISPLAY,
  MAP_VIEWER_JITTER_SALT,
  MAP_VIEWER_LIVE_SOURCE,
  MAP_VIEWER_MAP_ID,
  MAP_VIEWER_WORKSPACE_ID,
  createTestViewerMap,
  createTestViewerRendering,
  renderMapViewer,
} from "./MapViewer.testFixtures";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { MapCanvasOptions } from "@/views/GisApp/MapCanvas/useMapCanvas";

const {
  downloadMapSnapshotMock,
  placesState,
  useGetDatasetsMock,
  useGetJitterSaltMock,
  useGetMapByIdMock,
  useMapCanvasSpy,
  useMapLayerRenderingMock,
  usePlacesDatasetIdsMock,
} = vi.hoisted(() => {
  return {
    downloadMapSnapshotMock: vi.fn(),
    placesState: { placesDatasetIds: new Set<string>() },
    useGetDatasetsMock: vi.fn(),
    useGetJitterSaltMock: vi.fn(),
    useGetMapByIdMock: vi.fn(),
    useMapCanvasSpy: vi.fn<(options: MapCanvasOptions) => void>(),
    useMapLayerRenderingMock: vi.fn(),
    usePlacesDatasetIdsMock: vi.fn(),
  };
});

vi.mock("@/views/GisApp/setUpMapLibre/setUpMapLibre", () => {
  return {};
});
vi.mock("@/views/GisApp/MapCanvas/useMapCanvas", () => {
  return {
    useMapCanvas: (options: MapCanvasOptions) => {
      useMapCanvasSpy(options);
      return {
        containerRef: { current: null },
        mapInstance: { mapRef: { current: undefined } },
      };
    },
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      useGetById: useGetMapByIdMock,
      useGetJitterSalt: useGetJitterSaltMock,
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { useGetAll: useGetDatasetsMock } };
});
vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetIds: (workspaceId: string) => {
        usePlacesDatasetIdsMock(workspaceId);
        return placesState.placesDatasetIds;
      },
    },
  };
});
vi.mock(
  "@/views/GisApp/useGisApp/MapSourceHydration/useHydratedMapSources/useHydratedMapConfig",
  () => {
    return {
      useHydratedMapConfig: ({ config }: { config: AvaMapConfig.T }) => {
        return {
          config,
          issues: [],
          readyColumns: [],
          readyAttributes: [],
        };
      },
    };
  },
);
vi.mock("@/views/GisApp/layers/useMapLayerRendering", () => {
  return { useMapLayerRendering: useMapLayerRenderingMock };
});
vi.mock(
  "@/views/GisApp/useRequestSpatialExtension/useRequestSpatialExtension",
  () => {
    return { useRequestSpatialExtension: vi.fn() };
  },
);
vi.mock(
  "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient",
  () => {
    return {
      PublicMapSnapshotStorageClient: {
        downloadMapSnapshot: downloadMapSnapshotMock,
      },
    };
  },
);

describe("MapViewer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    placesState.placesDatasetIds = new Set();
    useGetDatasetsMock.mockReturnValue([[], false]);
    useMapLayerRenderingMock.mockReturnValue(createTestViewerRendering());
    useGetJitterSaltMock.mockReturnValue([MAP_VIEWER_JITTER_SALT, false]);
  });

  it("shows a live map's legend and attribution to a viewer with access", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([MapLayer.makeEmpty("Schools")]),
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(
      screen.getByRole("region", { name: "Map of Coverage risk" }),
    ).toBeInTheDocument();
    // The legend names the layer in its group header and its swatch row.
    expect(screen.getAllByText("Schools").length).toBeGreaterThan(0);
    expect(
      screen.getByText("MapLibre, OpenStreetMap contributors"),
    ).toBeInTheDocument();
  });

  it("renders a live map with the map's own displacement salt", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([MapLayer.makeEmpty("Schools")]),
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(useMapLayerRenderingMock).toHaveBeenCalledWith(
      expect.objectContaining({
        jitterSalt: MAP_VIEWER_JITTER_SALT,
        workspaceId: MAP_VIEWER_WORKSPACE_ID,
      }),
    );
  });

  it("keeps a live map's authorized layers and panned camera across offline style swaps", () => {
    const layer = createQueryableLayer();
    const map = createTestViewerMap([layer]);
    useGetDatasetsMock.mockReturnValue([[layer.source.dataSource], false]);
    useGetMapByIdMock.mockReturnValue([map, false]);
    const connection = vi
      .spyOn(window.navigator, "onLine", "get")
      .mockReturnValue(true);
    const pannedView: AvaMapConfig.ViewState = { center: [18, 28], zoom: 7 };
    try {
      renderMapViewer(MAP_VIEWER_LIVE_SOURCE);
      const initialCanvas = useMapCanvasSpy.mock.lastCall?.[0];
      expect(initialCanvas).toMatchObject({
        basemap: map.config.basemap,
        view: map.config.view,
      });
      act(() => {
        initialCanvas?.onViewChange?.(pannedView);
      });
      act(() => {
        connection.mockReturnValue(false);
        window.dispatchEvent(new Event("offline"));
      });
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          basemap: { type: "none", background: expect.any(String) },
          spec: initialCanvas?.spec,
          view: pannedView,
        }),
      );
      expect(useMapLayerRenderingMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          mapConfig: map.config,
          jitterSalt: MAP_VIEWER_JITTER_SALT,
          workspaceId: MAP_VIEWER_WORKSPACE_ID,
          view: pannedView,
        }),
      );
      act(() => {
        connection.mockReturnValue(true);
        window.dispatchEvent(new Event("online"));
      });
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          basemap: map.config.basemap,
          view: pannedView,
        }),
      );
    } finally {
      connection.mockRestore();
    }
  });

  it("keeps a custom provider's attribution when the live canvas switches offline", () => {
    const map = createTestViewerMap([]);
    const basemap = {
      type: "custom",
      kind: "xyz",
      url: "https://tiles.example/{z}/{x}/{y}.png",
      attribution: "Clinic Tile Service",
    } as const;
    useGetMapByIdMock.mockReturnValue([
      { ...map, config: { ...map.config, basemap } },
      false,
    ]);
    const connection = vi
      .spyOn(window.navigator, "onLine", "get")
      .mockReturnValue(true);
    try {
      renderMapViewer(MAP_VIEWER_LIVE_SOURCE);
      expect(screen.getByText("Clinic Tile Service")).toBeInTheDocument();
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ basemap }),
      );

      act(() => {
        connection.mockReturnValue(false);
        window.dispatchEvent(new Event("offline"));
      });

      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          basemap: { type: "none", background: expect.any(String) },
        }),
      );
      expect(screen.getByText("Clinic Tile Service")).toBeInTheDocument();
    } finally {
      connection.mockRestore();
    }
  });

  it("uses a changed authored camera for the live viewport after a viewer pans", () => {
    const map = createTestViewerMap([]);
    const { rerender } = render(
      <LiveMapViewerContent
        avaMap={map}
        jitterSalt={MAP_VIEWER_JITTER_SALT}
        display={MAP_VIEWER_DISPLAY}
      />,
    );
    act(() => {
      useMapCanvasSpy.mock.lastCall?.[0].onViewChange?.({
        center: [18, 28],
        zoom: 7,
      });
    });

    const view: AvaMapConfig.ViewState = { center: [15, 24], zoom: 5 };
    rerender(
      <LiveMapViewerContent
        avaMap={{ ...map, config: { ...map.config, view } }}
        jitterSalt={MAP_VIEWER_JITTER_SALT}
        display={MAP_VIEWER_DISPLAY}
      />,
    );

    expect(useMapLayerRenderingMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ view }),
    );
    expect(useMapCanvasSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({ view }),
    );
  });

  it("keeps an author's background color in a map with no basemap", () => {
    const map = createTestViewerMap([]);
    const basemap = { type: "none", background: "#123456" } as const;
    useGetMapByIdMock.mockReturnValue([{ ...map, config: { ...map.config, basemap } }, false]);
    const connection = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    try {
      renderMapViewer(MAP_VIEWER_LIVE_SOURCE);
      expect(useMapCanvasSpy).toHaveBeenLastCalledWith(expect.objectContaining({ basemap }));
    } finally {
      connection.mockRestore();
    }
  });

  it("reads the live map's salt for that map only", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([MapLayer.makeEmpty("Schools")]),
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(useGetJitterSaltMock).toHaveBeenCalledWith({
      mapId: MAP_VIEWER_MAP_ID,
    });
  });

  it("waits for the live map's salt before drawing anything", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([MapLayer.makeEmpty("Schools")]),
      false,
    ]);
    useGetJitterSaltMock.mockReturnValue([undefined, true]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(useMapLayerRenderingMock).not.toHaveBeenCalled();
  });

  it("draws a live map for a viewer who cannot edit it with a throwaway salt", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([MapLayer.makeEmpty("Schools")]),
      false,
    ]);
    useGetJitterSaltMock.mockReturnValue([undefined, false]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    const jitterSalt = useMapLayerRenderingMock.mock.lastCall?.[0]?.jitterSalt;
    expect(jitterSalt).toMatch(/^[0-9a-f-]{36}$/);
    expect(jitterSalt).not.toBe(MAP_VIEWER_JITTER_SALT);
  });

  it("keeps a places layer's internal id out of a live popup", () => {
    const layer = createQueryableLayer();
    const dataset = layer.source.dataSource as Dataset.T;
    placesState.placesDatasetIds = new Set([dataset.id]);
    useGetDatasetsMock.mockReturnValue([[dataset], false]);
    useGetMapByIdMock.mockReturnValue([createTestViewerMap([layer]), false]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);
    act(() => {
      useMapCanvasSpy.mock.lastCall?.[0]?.onFeatureClick(
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [0, 0] },
          properties: { name: "Clinic A", place_id: "place-1" },
        },
        MapLayerIds.toLayerId(layer.id),
      );
    });

    const popup = screen.getByRole("region", { name: "Cases" });
    expect(within(popup).getByText("Clinic A")).toBeInTheDocument();
    expect(within(popup).queryByText("place_id")).not.toBeInTheDocument();
    expect(usePlacesDatasetIdsMock).toHaveBeenCalledWith(
      MAP_VIEWER_WORKSPACE_ID,
    );
  });

  it("closes a live popup on Escape after focusing its close button", () => {
    const layer = createQueryableLayer();
    const dataset = layer.source.dataSource as Dataset.T;
    useGetDatasetsMock.mockReturnValue([[dataset], false]);
    useGetMapByIdMock.mockReturnValue([createTestViewerMap([layer]), false]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);
    act(() => {
      useMapCanvasSpy.mock.lastCall?.[0]?.onFeatureClick(
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [0, 0] },
          properties: { name: "Clinic A" },
        },
        MapLayerIds.toLayerId(layer.id),
      );
    });

    const popup = screen.getByRole("region", { name: "Cases" });
    const closeButton = within(popup).getByRole("button", { name: "Close" });
    expect(closeButton).toHaveFocus();
    fireEvent.keyDown(closeButton, { key: "Escape" });
    expect(
      screen.queryByRole("region", { name: "Cases" }),
    ).not.toBeInTheDocument();
  });

  it("keeps a live popup open when Escape is pressed elsewhere on the page", () => {
    const layer = createQueryableLayer();
    const dataset = layer.source.dataSource as Dataset.T;
    useGetDatasetsMock.mockReturnValue([[dataset], false]);
    useGetMapByIdMock.mockReturnValue([createTestViewerMap([layer]), false]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);
    act(() => {
      useMapCanvasSpy.mock.lastCall?.[0]?.onFeatureClick(
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [0, 0] },
          properties: { name: "Clinic A" },
        },
        MapLayerIds.toLayerId(layer.id),
      );
    });
    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(screen.getByRole("region", { name: "Cases" })).toBeInTheDocument();
  });

  it("waits for dataset access before drawing a live map", () => {
    useGetDatasetsMock.mockReturnValue([undefined, true]);
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([createQueryableLayer()]),
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(screen.getByLabelText("Loading the map")).toBeInTheDocument();
    expect(useMapCanvasSpy).not.toHaveBeenCalled();
    expect(useMapLayerRenderingMock).not.toHaveBeenCalled();
  });

  it("tells a viewer who cannot read the map that they have no access", () => {
    useGetMapByIdMock.mockReturnValue([undefined, false]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(
      screen.getByText("You don't have access to this map"),
    ).toBeInTheDocument();
    expect(useMapCanvasSpy).not.toHaveBeenCalled();
  });

  it("tells a viewer who cannot read a layer's dataset that they have no access", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([createQueryableLayer()]),
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(
      screen.getByText("You don't have access to this map"),
    ).toBeInTheDocument();
    expect(useMapCanvasSpy).not.toHaveBeenCalled();
    expect(useMapLayerRenderingMock).not.toHaveBeenCalled();
  });
});
