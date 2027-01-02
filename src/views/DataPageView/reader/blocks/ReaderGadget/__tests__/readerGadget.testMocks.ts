import { vi } from "vitest";
import type { User } from "$/models/User/User";
import type { MapCanvasOptions } from "@/views/GisApp/MapCanvas/useMapCanvas";

/** Provides the map, relation and viewer service doubles. */
const mock = vi.hoisted(() => {
  return {
    startLayerQueries: vi.fn(),
    getMap: vi.fn(),
    getSalt: vi.fn(),
    getDatasets: vi.fn(),
    getDefinitions: vi.fn(),
    getColumns: vi.fn(),
    getAttributes: vi.fn(),
    getMappings: vi.fn(),
    canvas: vi.fn<(options: MapCanvasOptions) => void>(),
    runQuery: vi.fn(),
    runRawQuery: vi.fn(),
    getTableNames: vi.fn(),
    getMember: vi.fn(),
    storeRelation: vi.fn(),
    useRoles: vi.fn(),
    user: { id: "map-reader" as User.Id } as { id: User.Id } | undefined,
  };
});

export { mock };

vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    AvaMapClient: withQueryHooks(
      {
        ...createServiceClient("AvaMapClient"),
        getById: mock.getMap,
        getJitterSalt: mock.getSalt,
      },
      { queryFns: ["getById", "getJitterSalt"] },
    ),
  };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@tanstack/react-router")>()),
    getRouteApi: () => {
      return {
        useRouteContext: () => {
          return { user: mock.user };
        },
      };
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    DatasetClient: withQueryHooks(
      { ...createServiceClient("DatasetClient"), getAll: mock.getDatasets },
      { queryFns: ["getAll"] },
    ),
  };
});

vi.mock("@/clients/datasets/DatasetColumnClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    DatasetColumnClient: withQueryHooks(
      {
        ...createServiceClient("DatasetColumnClient"),
        getAll: mock.getColumns,
      },
      { queryFns: ["getAll"] },
    ),
  };
});

vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    VirtualDatasetClient: withQueryHooks(
      { ...createServiceClient("VirtualDataset"), getAll: mock.getDefinitions },
      { queryFns: ["getAll"] },
    ),
  };
});

vi.mock("@/clients/ontology/ConceptAttributeClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    ConceptAttributeClient: withQueryHooks(
      {
        ...createServiceClient("ConceptAttributeClient"),
        getAll: mock.getAttributes,
      },
      { queryFns: ["getAll"] },
    ),
  };
});

vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: mock.getMappings } };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: mock.runQuery } };
});

vi.mock(
  "@/clients/qetl/assertWorkspaceMembership/assertWorkspaceMembership",
  () => {
    return { assertWorkspaceMembership: mock.getMember };
  },
);

vi.mock("@/clients/ontology/ConceptClient", () => {
  return {
    ConceptClient: {
      getAll: async () => {
        return [];
      },
    },
  };
});

vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
});

vi.mock(
  "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache",
  async () => {
    const { createInMemoryRelationCache } =
      await import("@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache");
    return {
      DexieRelationCache: {
        ...createInMemoryRelationCache(),
        write: mock.storeRelation,
      },
    };
  },
);

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      getTableOrViewNames: mock.getTableNames,
      loadParquet: vi.fn(),
      projectParquetBlob: async ({ parquetBlob }: { parquetBlob: Blob }) => {
        return parquetBlob;
      },
      runRawQuery: mock.runRawQuery,
    },
  };
});

vi.mock("@/views/GisApp/useDuckDbSpatialAvailability", () => {
  return {
    useDuckDbSpatialAvailability: () => {
      return "available";
    },
  };
});

vi.mock(
  "@/views/GisApp/useRequestSpatialExtension/useRequestSpatialExtension",
  () => {
    return { useRequestSpatialExtension: vi.fn() };
  },
);

vi.mock("@/clients/places/VirtualPlacesStore/VirtualPlacesStore", () => {
  return {
    VirtualPlacesStore: {
      usePlacesDatasetIds: () => {
        return new Set();
      },
    },
  };
});

vi.mock("@/clients/permissions/PermissionsClient", () => {
  return { PermissionsClient: { useGetMemberAppRoles: mock.useRoles } };
});

vi.mock("@/views/GisApp/setUpMapLibre/setUpMapLibre", () => {
  return {};
});

vi.mock(
  "@/views/GisApp/MapViewer/useLiveMapViewerState",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/views/GisApp/MapViewer/useLiveMapViewerState")
      >()),
      useLiveMapViewerState: mock.startLayerQueries,
    };
  },
);

vi.mock("@/views/GisApp/MapCanvas/useMapCanvas", () => {
  return {
    useMapCanvas: (options: MapCanvasOptions) => {
      mock.canvas(options);
      return {
        containerRef: { current: null },
        mapInstance: { mapRef: { current: undefined } },
      };
    },
  };
});
