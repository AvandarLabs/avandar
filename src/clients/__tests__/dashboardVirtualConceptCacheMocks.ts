import { vi } from "vitest";

/** Public map writes through virtual caches and native concept queries. */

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
    resolveMappingsMock: vi.fn(),
    runQueryMock: vi.fn(),
    uploadMock: uploadTransport,
    storageFromMock: vi.fn(() => {
      return { upload: uploadTransport };
    }),
    claimMock: vi.fn(),
    commitMock: vi.fn(),
    loadCsvMock: vi.fn(),
    loadParquetMock: vi.fn(),
    getTableNamesMock: vi.fn(),
    getConceptsMock: vi.fn(),
    getSessionMock: vi.fn(),
    getWorkspacesMock: vi.fn(),
    getIndividualsMock: vi.fn(),
    getStatusesMock: vi.fn(),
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
  resolveMappingsMock,
  runQueryMock,
  uploadMock,
  storageFromMock,
  claimMock,
  commitMock,
  loadCsvMock,
  loadParquetMock,
  getTableNamesMock,
  getConceptsMock,
  getSessionMock,
  getWorkspacesMock,
  getIndividualsMock,
  getStatusesMock,
  operations,
} = fixtureMocks0;

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: getSessionMock } };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return {
    WorkspaceClient: {
      withCache: () => {
        return {
          withFetchQuery: () => {
            return { getWorkspacesOfCurrentUser: getWorkspacesMock };
          },
        };
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return {
    ConceptClient: {
      getAll: getConceptsMock,
      QueryKeys: {
        getAll: (params: unknown) => {
          return ["ConceptClient", "getAll", params];
        },
      },
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: getConceptsMock };
          },
          withFetchQuery: () => {
            return { getAll: getConceptsMock };
          },
        };
      },
    },
  };
});
vi.mock("@/clients/ontology/IndividualClient", () => {
  return { IndividualClient: { getAll: getIndividualsMock } };
});
vi.mock("@/clients/ontology/ConceptStatusClient", () => {
  return { ConceptStatusClient: { getAll: getStatusesMock } };
});
vi.mock(
  "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache",
  async () => {
    const { createInMemoryRelationCache } =
      await import("@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache");
    return { DexieRelationCache: createInMemoryRelationCache() };
  },
);

// The native runner uses transport doubles around the application clients.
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
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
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
  return {
    DatasetClient: {
      QueryKeys: {
        getAll: (params: unknown) => {
          return ["DatasetClient", "getAll", params];
        },
      },
      getAll: getDatasetsMock,
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: getDatasetsMock };
          },
          withFetchQuery: () => {
            return { getAll: getDatasetsMock };
          },
        };
      },
    },
  };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: {
      QueryKeys: {
        getAll: () => {
          return ["DatasetColumnClient", "getAll"];
        },
      },
      getAll: getColumnsMock,
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: getColumnsMock };
          },
          withFetchQuery: () => {
            return { getAll: getColumnsMock };
          },
        };
      },
    },
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      QueryKeys: {
        getAll: (params: unknown) => {
          return ["VirtualDatasetClient", "getAll", params];
        },
      },
      getClientName: () => {
        return "VirtualDatasetClient";
      },
      getAll: getVirtualDatasetsMock,
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: getVirtualDatasetsMock };
          },
        };
      },
    },
  };
});
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return {
    CsvFileDatasetClient: {
      withCache: () => {
        return {
          withEnsureQueryData: () => {
            return { getAll: getDatasetsMock };
          },
        };
      },
    },
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      getAll: getAttributesMock,
      getAllAttributeMappings: resolveMappingsMock,
    },
  };
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return { DatasetColumnMappingClient: { getAll: getMappingsMock } };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      ensureSpatial: vi.fn().mockResolvedValue(true),
      runRawQuery: runQueryMock,
      loadCsv: loadCsvMock,
      loadParquet: loadParquetMock,
      getTableOrViewNames: getTableNamesMock,
    },
  };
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
