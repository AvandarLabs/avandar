import { vi } from "vitest";

const fixtureMocks0 = vi.hoisted(() => {
  const uploadTransport =
    vi.fn<(path: string, body: Blob) => Promise<{ error: null }>>();
  return {
    getMapMock: vi.fn(),
    getSaltMock: vi.fn(),
    getDatasetsMock: vi.fn(),
    getColumnsMock: vi.fn(),
    getAttributesMock: vi.fn(),
    getMappingsMock: vi.fn(),
    getVirtualDatasetsMock: vi.fn(),
    runQueryMock: vi.fn(),
    uploadMock: uploadTransport,
    storageFromMock: vi.fn(() => {
      return { upload: uploadTransport };
    }),
    claimMock: vi.fn(),
    commitMock: vi.fn(),
    operations: [] as string[],
  };
});

/** Transport doubles for publication tests. */
export const {
  getMapMock,
  getSaltMock,
  getDatasetsMock,
  getColumnsMock,
  getAttributesMock,
  getMappingsMock,
  getVirtualDatasetsMock,
  runQueryMock,
  uploadMock,
  storageFromMock,
  claimMock,
  commitMock,
  operations,
} = fixtureMocks0;

// Executed queries run without the app's translation macro transform.
vi.mock("@lingui/core/macro", () => {
  return {
    msg: (parts: TemplateStringsArray) => {
      return { id: parts.join("") };
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return { DictionaryBindingClient: { getAll: vi.fn() } };
});
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return { LocalDatasetClient: { getById: vi.fn() } };
});
vi.mock("@/clients/datasets/source-datasets/OpenDataDatasetClient", () => {
  return { OpenDataDatasetClient: { getOne: vi.fn() } };
});
vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return { DatasetParquetStorageClient: { downloadDataset: vi.fn() } };
  },
);
vi.mock(
  "@/clients/storage/OpenDatasetParquetStorageClient/OpenDatasetParquetStorageClient",
  () => {
    return { OpenDatasetParquetStorageClient: { download: vi.fn() } };
  },
);
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { storage: { from: storageFromMock } };
      },
    },
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return { AvaMapClient: { getById: getMapMock, getJitterSalt: getSaltMock } };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: { getAll: getDatasetsMock } };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: { getAll: getColumnsMock } };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      getAll: getVirtualDatasetsMock,
      getClientName: () => {
        return "VirtualDatasetClient";
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return { ConceptAttributeClient: { getAll: getAttributesMock } };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: getMappingsMock } };
});
// None of these suites' datasets have location settings.
vi.mock(
  "@/views/GisApp/layers/locatedDatasets/getLocatedDatasetsFromLayers/getLocatedDatasetsFromLayers",
  () => {
    return {
      getLocatedDatasetsFromLayers: async () => {
        return {
          bindings: [],
          locatedDatasets: new Map(),
          assertSourcesCurrent: () => {},
        };
      },
    };
  },
);
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { ensureSpatial: vi.fn().mockResolvedValue(true) } };
});
vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return { WorkspaceQuerySession: { runQuery: runQueryMock } };
});
vi.mock(
  "@/clients/queries/runStructuredQueryWithMetadata/runStructuredQueryWithMetadata",
  () => {
    return { runStructuredQueryWithMetadata: vi.fn() };
  },
);
vi.mock(
  "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient",
  () => {
    return {
      PublicDatasetParquetStorageClient: {
        reconcileDatasetsForDashboard: vi.fn(async () => {
          operations.push("reconcile");
        }),
      },
    };
  },
);
vi.mock(
  "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardSnapshotTransitions")
      >()),
      createTransitionClaim: claimMock,
      updateDashboardModelIfUnchanged: commitMock,
    };
  },
);
