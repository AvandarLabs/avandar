import { prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { MapSnapshotJson } from "@/clients/maps/MapSnapshot/MapSnapshotJson/MapSnapshotJson";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { screen, waitFor, within } from "@/test-utils";
import { MapLayerIds } from "@/views/GisApp/layers/MapLayerIds";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import publishedSnapshotJson from "./MapViewer.publishedSnapshot.json";
import {
  MAP_VIEWER_DISPLAY,
  MAP_VIEWER_JITTER_SALT,
  MAP_VIEWER_LIVE_SOURCE,
  MAP_VIEWER_SNAPSHOT_SOURCE,
  createTestMapSnapshot,
  createTestViewerMap,
  createTestViewerRendering,
  renderMapViewer,
} from "./MapViewer.testFixtures";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";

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
    useMapCanvasSpy: vi.fn(),
    useMapLayerRenderingMock: vi.fn(),
    usePlacesDatasetIdsMock: vi.fn(),
  };
});

vi.mock("@/views/GisApp/setUpMapLibre/setUpMapLibre", () => {
  return {};
});
vi.mock("@/views/GisApp/MapCanvas/useMapCanvas", () => {
  return {
    useMapCanvas: (options: unknown) => {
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
  return {
    useMapLayerRendering: (options: { mapConfig: unknown }) => {
      return {
        locatedMapConfig: options.mapConfig,
        ...useMapLayerRenderingMock(options),
      };
    },
  };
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

describe("MapViewer display and snapshots", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    placesState.placesDatasetIds = new Set();
    useGetDatasetsMock.mockReturnValue([[], false]);
    useMapLayerRenderingMock.mockReturnValue(createTestViewerRendering());
    useGetJitterSaltMock.mockReturnValue([MAP_VIEWER_JITTER_SALT, false]);
  });

  it("starts the legend collapsed on a short map", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([MapLayer.makeEmpty("Schools")]),
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE, {
      ...MAP_VIEWER_DISPLAY,
      heightPx: 240,
    });

    expect(
      screen.getByRole("button", { name: "Expand the legend" }),
    ).toBeInTheDocument();
  });

  it("starts the legend open on a tall map", () => {
    useGetMapByIdMock.mockReturnValue([
      createTestViewerMap([MapLayer.makeEmpty("Schools")]),
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(
      screen.getByRole("button", { name: "Collapse the legend" }),
    ).toBeInTheDocument();
  });

  it("leaves the disclaimer out when no disputed boundary is drawn", () => {
    const map = createTestViewerMap([MapLayer.makeEmpty("Districts")]);
    useGetMapByIdMock.mockReturnValue([
      {
        ...map,
        config: {
          ...map.config,
          exportLayout: {
            ...map.config.exportLayout,
            disclaimer: "Lines are not borders.",
          },
        },
      },
      false,
    ]);

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(
      screen.queryByText("Lines are not borders."),
    ).not.toBeInTheDocument();
  });

  it("shows the map's disclaimer when a disputed boundary is drawn", () => {
    const map = createTestViewerMap([MapLayer.makeEmpty("Districts")]);
    useGetMapByIdMock.mockReturnValue([
      {
        ...map,
        config: {
          ...map.config,
          exportLayout: {
            ...map.config.exportLayout,
            disclaimer: "Lines are not borders.",
          },
        },
      },
      false,
    ]);
    useMapLayerRenderingMock.mockReturnValue(createTestViewerRendering(true));

    renderMapViewer(MAP_VIEWER_LIVE_SOURCE);

    expect(screen.getByText("Lines are not borders.")).toBeInTheDocument();
  });

  it("draws a public map from its snapshot without running layer queries", async () => {
    const layer = createQueryableLayer();
    const point: GeoJSON.Point = {
      type: "Point",
      coordinates: [-73.98, 40.75],
    };
    downloadMapSnapshotMock.mockResolvedValue(
      createTestMapSnapshot(layer, point),
    );

    renderMapViewer(MAP_VIEWER_SNAPSHOT_SOURCE);

    await waitFor(() => {
      const spec = useMapCanvasSpy.mock.lastCall?.[0]?.spec;
      expect(
        spec?.sources[MapLayerIds.toSourceId(layer.id)]?.data.features[0]
          ?.geometry,
      ).toEqual(point);
    });
    expect(useMapLayerRenderingMock).not.toHaveBeenCalled();
    expect(useGetDatasetsMock).not.toHaveBeenCalled();
    expect(usePlacesDatasetIdsMock).not.toHaveBeenCalled();
  });

  it("fans out a public map's stacked points without reading location settings", async () => {
    const readSettings = vi.spyOn(CatalogReads, "getGeocodingBindingQuery");
    const authorizeRead = vi.spyOn(LocationReadScope, "authorizeDatasetRead");
    const layer = { ...createQueryableLayer(), spreadsStackedPoints: true };
    const point: GeoJSON.Point = {
      type: "Point",
      coordinates: [-73.98, 40.75],
    };
    const snapshot = createTestMapSnapshot(layer, point);
    const [published] = snapshot.layers[0]!.featureCollection.features;
    snapshot.layers[0]!.featureCollection.features.push({
      ...published!,
      id: 1,
    });
    downloadMapSnapshotMock.mockResolvedValue(snapshot);

    renderMapViewer(MAP_VIEWER_SNAPSHOT_SOURCE);

    await waitFor(() => {
      const spec = useMapCanvasSpy.mock.lastCall?.[0]?.spec;
      const drawnPositions = spec?.sources[
        MapLayerIds.toSourceId(layer.id)
      ]?.data.features.map((feature: GeoJSON.Feature<GeoJSON.Point>) => {
        return JSON.stringify(feature.geometry.coordinates);
      });
      expect(new Set(drawnPositions).size).toBe(2);
    });
    expect(readSettings).not.toHaveBeenCalled();
    expect(authorizeRead).not.toHaveBeenCalled();
  });

  it("draws a published map in the classes its saved legend counted", async () => {
    // This file was published when a category matched only text equal to it,
    // spaces included. The tier 3 does not match the saved category " 3 ", and
    // the country "USA " does not match "USA", so both were published as Other.
    const snapshot = MapSnapshotJson.fromJson(
      JSON.stringify(publishedSnapshotJson),
    );
    downloadMapSnapshotMock.mockResolvedValue(snapshot);

    renderMapViewer(MAP_VIEWER_SNAPSHOT_SOURCE);

    await waitFor(() => {
      const sources = useMapCanvasSpy.mock.lastCall?.[0]?.spec?.sources ?? {};
      const drawnClassIndexes = snapshot.config.layers.map((layer) => {
        return sources[MapLayerIds.toSourceId(layer.id)]?.data.features.map(
          (feature: GeoJSON.Feature) => {
            return feature.properties?.__avandar_class_index;
          },
        );
      });
      expect(drawnClassIndexes).toEqual([
        [3, 1, undefined],
        [2, 1, undefined],
      ]);
    });
    const legendRows = screen.getAllByRole("listitem").map((row) => {
      return within(row).getAllByText(/\w/).map(prop("textContent"));
    });
    expect(legendRows).toEqual([
      ["United States", "0"],
      ["Canada", "1"],
      ["Other", "1"],
      ["No data", "1"],
      ["Tier 3", "0"],
      ["Tier 4", "1"],
      ["Tier 5", "0"],
      ["Other", "1"],
      ["No data", "1"],
    ]);
  });

  it("explains a map that was added after the last publish", async () => {
    downloadMapSnapshotMock.mockResolvedValue(undefined);

    renderMapViewer(MAP_VIEWER_SNAPSHOT_SOURCE);

    expect(
      await screen.findByText(
        "This map was added after the dashboard was last published. Publish again to show it here.",
      ),
    ).toBeInTheDocument();
  });
});
