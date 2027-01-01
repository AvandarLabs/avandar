/**
 * Module mocks and setup shared by the `useGisApp` test files. Importing this
 * module registers the mocks before `useGisApp` loads.
 */
import { Model } from "@avandar/models";
import { vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return {
    expandPanelMock: vi.fn(),
    saveMapConfigMock: vi.fn(),
    useMapLayersDataMock: vi.fn(() => {
      return new Map();
    }),
    placesState: {
      placesDatasetIds: new Set<string>(),
      datasetColumns: [] as unknown[],
    },
    mapCanvasState: {
      interactiveLayerIds: [] as readonly string[],
      lastCreatedAnnotationId: undefined as
        | AvaMapConfig.AnnotationFeatureId
        | undefined,
    },
  };
});

/** The mock handles and mutable state behind the module mocks. */
export const gisAppMocks = mocks;

vi.mock("@/views/GisApp/shell/ChromePanelState/ChromePanelState", () => {
  return {
    ChromePanelState: {
      fromCanvasWidth: () => {
        return { layers: false, inspector: true, legend: false };
      },
      useChromePanelState: () => {
        return {
          panelState: { layers: false, inspector: true, legend: false },
          togglePanel: vi.fn(),
          expandPanel: mocks.expandPanelMock,
        };
      },
    },
  };
});

vi.mock("@/views/GisApp/MapCanvas/useMapCanvas", () => {
  return {
    useMapCanvas: (options: { interactiveLayerIds: readonly string[] }) => {
      mocks.mapCanvasState.interactiveLayerIds = options.interactiveLayerIds;
      return {
        containerRef: { current: null },
        mapInstance: { mapRef: { current: null } },
        invalidRingStatus: undefined,
        measureVertices: [],
        lastCreatedAnnotationId: mocks.mapCanvasState.lastCreatedAnnotationId,
      };
    },
  };
});

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: {
      saveMapConfig: mocks.saveMapConfigMock,
      QueryKeys: {
        getAll: () => {
          return ["AvaMap", "getAll"];
        },
      },
    },
  };
});

vi.mock("@/config/AvaQueryClient", () => {
  return {
    AvaQueryClient: { invalidateQueries: vi.fn() },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [[]];
      },
    },
  };
});

vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      useGetAll: () => {
        return [undefined, false, { isSuccess: false }];
      },
    },
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      useGetAll: () => {
        return [mocks.placesState.datasetColumns, false, { isSuccess: true }];
      },
    },
  };
});

vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetIds: () => {
        return mocks.placesState.placesDatasetIds;
      },
    },
  };
});

vi.mock("@/views/GisApp/layers/useMapLayersData/useMapLayersData", () => {
  return {
    useMapLayersData: mocks.useMapLayersDataMock,
  };
});

/** Hook under test, loaded after its dependencies are mocked. */
export const { useGisApp } = await import("@/views/GisApp/useGisApp/useGisApp");

/** Workspace shared by the GIS app fixtures. */
export const WORKSPACE_ID = uuid<Workspace.Id>();

/** An unsaved-looking map with the given config. */
export function createAvaMap(
  config: AvaMapConfig.T = AvaMapConfig.makeEmpty(),
): AvaMap.T {
  return Model.make("AvaMap", {
    id: uuid<AvaMap.Id>(),
    workspaceId: WORKSPACE_ID,
    ownerId: uuid<User.Id>(),
    ownerProfileId: uuid<UserProfile.Id>(),
    createdAt: "2026-08-14T00:00:00.000Z",
    updatedAt: "2026-08-14T00:00:00.000Z",
    name: "Untitled map",
    description: undefined,
    isPublic: false,
    isRestricted: false,
    slug: undefined,
    config,
  });
}
