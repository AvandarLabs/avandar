/**
 * Transport doubles for publishing maps of located datasets through the real
 * publish flow, the real workspace query session, and native DuckDB.
 */
import { vi } from "vitest";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type {
  DuckDbLoadParquetOptions,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";

const mocks = vi.hoisted(() => {
  return {
    harness: { current: undefined as NodeDuckDbHarness | undefined },
    acquireDataset: vi.fn(),
    datasets: vi.fn(),
    columns: vi.fn(),
    virtualDatasets: vi.fn(),
    csvSources: vi.fn(),
    map: vi.fn(),
    jitterSalt: vi.fn(),
    session: vi.fn(),
    workspaces: vi.fn(),
    locationSettings: vi.fn(),
    foundLocations: vi.fn(),
    uploadDataset: vi.fn(),
    uploadMapObject: vi.fn(),
    reconcile: vi.fn(),
    claim: vi.fn(),
    commit: vi.fn(),
    abort: vi.fn(),
  };
});

/** What each transport answers in the located map publication tests. */
export const locatedMapMocks = mocks;

/** A client that answers through the query cache it is given. */
const { mockClient } = vi.hoisted(() => {
  return {
    mockClient: async (
      clientName: string,
      methods: Record<string, (params?: unknown) => Promise<unknown>>,
    ) => {
      const { buildCachedClientMock } =
        await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
      return {
        [clientName]: {
          ...buildCachedClientMock({ clientName, methods }),
          getClientName: () => {
            return clientName;
          },
        },
      };
    },
  };
});

const { readNothing } = vi.hoisted(() => {
  return {
    readNothing: async (): Promise<never[]> => {
      return [];
    },
  };
});

// Executed queries run without the app's translation macro transform.
vi.mock("@lingui/core/macro", () => {
  return {
    msg: (strings: TemplateStringsArray, ...values: unknown[]) => {
      return { id: String.raw({ raw: strings }, ...values) };
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {
          storage: {
            from: () => {
              return { upload: mocks.uploadMapObject };
            },
          },
        };
      },
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: mocks.session } };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return mockClient("WorkspaceClient", {
    getWorkspacesOfCurrentUser: mocks.workspaces,
  });
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: { getById: mocks.map, getJitterSalt: mocks.jitterSalt },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return mockClient("DatasetClient", { getAll: mocks.datasets });
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return mockClient("DatasetColumnClient", { getAll: mocks.columns });
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return mockClient("VirtualDatasetClient", {
    getAll: mocks.virtualDatasets,
    getOne: async (filters) => {
      return (await mocks.virtualDatasets(filters))[0];
    },
  });
});
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return mockClient("CsvFileDatasetClient", { getAll: mocks.csvSources });
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return mockClient("DictionaryBindingClient", { getAll: readNothing });
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return mockClient("ConceptClient", { getAll: readNothing });
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return mockClient("ConceptAttributeClient", { getAll: readNothing });
});
vi.mock("@/clients/ontology/DatasetColumnMappingClient", () => {
  return mockClient("DatasetColumnMappingClient", { getAll: readNothing });
});
vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  () => {
    return mockClient("DatasetGeocodingBindingClient", {
      getByDatasetId: mocks.locationSettings,
      getAll: async (filters) => {
        const { where } = filters as {
          where: { dataset_id: { in: readonly Dataset.Id[] } };
        };
        const settings = await Promise.all(
          where.dataset_id.in.map((datasetId) => {
            return mocks.locationSettings({ datasetId });
          }),
        );
        return settings.filter(Boolean);
      },
    });
  },
);
vi.mock(
  "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient",
  () => {
    return mockClient("GeocodedAddressClient", {
      getAllByDatasetId: mocks.foundLocations,
    });
  },
);
vi.mock(
  "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient",
  () => {
    return {
      PublicDatasetParquetStorageClient: {
        uploadDataset: mocks.uploadDataset,
        reconcileDatasetsForDashboard: mocks.reconcile,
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
      createTransitionClaim: mocks.claim,
      updateDashboardModelIfUnchanged: mocks.commit,
      abortPublishTransition: mocks.abort,
      deletePriorSnapshotBestEffort: async () => {},
    };
  },
);
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      ensureSpatial: async () => {
        return true;
      },
      dropTableViewAndFile: (
        options: Parameters<NodeDuckDbHarness["dropTableViewAndFile"]>[0],
      ) => {
        return mocks.harness.current!.dropTableViewAndFile(options);
      },
      getTableOrViewNames: () => {
        return mocks.harness.current!.getTableOrViewNames();
      },
      loadParquet: (options: Readonly<DuckDbLoadParquetOptions>) => {
        return mocks.harness.current!.loadParquet(options);
      },
      // Query tokens include names no file has, which the client leaves out.
      projectParquetBlob: async (
        options: Parameters<NodeDuckDbHarness["projectParquetBlob"]>[0],
      ) => {
        const harness = mocks.harness.current!;
        const fileColumns = await harness.describeParquetBlob(
          options.parquetBlob,
        );
        const columns = options.columns.filter((column) => {
          return fileColumns.includes(column);
        });
        return columns.length === 0
          ? options.parquetBlob
          : await harness.projectParquetBlob({ ...options, columns });
      },
      runRawQuery: (sql: string, options?: RawQueryOptions) => {
        return mocks.harness.current!.runRawQuery(sql, options);
      },
    },
  };
});
// Stored datasets answer from `acquireDataset`; virtual ones run their SQL
// through the mediator, as the app's own wrapper does.
vi.mock("@/clients/qetl/wrappers/createDefaultRegistry", () => {
  return {
    createDefaultRegistry: (
      options: Readonly<{
        getDataset: (id: Dataset.Id) => Promise<{ sourceType: string }>;
        getRawSql: (ref: { id: Dataset.Id }) => Promise<string>;
        runParquetQuery: (query: {
          rawSql: string;
          datasetId: Dataset.Id;
        }) => Promise<{ parquetBlob: Blob }>;
      }>,
    ) => {
      return {
        resolve: (ref: { id: Dataset.Id }) => {
          return {
            name: "executed-test-wrapper",
            acquire: async () => {
              const dataset = await options.getDataset(ref.id);
              if (dataset.sourceType !== "virtual") {
                return await mocks.acquireDataset(ref.id);
              }
              const { parquetBlob } = await options.runParquetQuery({
                rawSql: await options.getRawSql(ref),
                datasetId: ref.id,
              });
              return { ref, parquetBlob };
            },
          };
        },
      };
    },
  };
});
