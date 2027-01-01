import { vi } from "vitest";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { MapCanvasOptions } from "@/views/GisApp/MapCanvas/useMapCanvas";

/** Captures services and canvas state for live map viewer tests. */
const mapViewerMocks = vi.hoisted(() => {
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

export { mapViewerMocks };

vi.mock("@/views/GisApp/setUpMapLibre/setUpMapLibre", () => {
  return {};
});
vi.mock("@/views/GisApp/MapCanvas/useMapCanvas", () => {
  return {
    useMapCanvas: (options: MapCanvasOptions) => {
      mapViewerMocks.useMapCanvasSpy(options);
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
      useGetById: mapViewerMocks.useGetMapByIdMock,
      useGetJitterSalt: mapViewerMocks.useGetJitterSaltMock,
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { useGetAll: mapViewerMocks.useGetDatasetsMock } };
});
vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetIds: (workspaceId: string) => {
        mapViewerMocks.usePlacesDatasetIdsMock(workspaceId);
        return mapViewerMocks.placesState.placesDatasetIds;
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
  return { useMapLayerRendering: mapViewerMocks.useMapLayerRenderingMock };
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
        downloadMapSnapshot: mapViewerMocks.downloadMapSnapshotMock,
      },
    };
  },
);
