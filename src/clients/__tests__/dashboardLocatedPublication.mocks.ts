/**
 * Client doubles for publishing a dashboard whose virtual datasets read a
 * located dataset through the real workspace query session and native DuckDB.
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
    acquire: vi.fn(),
    /** Called as a publish reads the dashboard, and then returns nothing. */
    dashboard: vi.fn(),
    /** Called as a publish checks the slug, and then returns nothing. */
    slug: vi.fn(),
    /** Called as a publish reads its stored settings, and returns nothing. */
    publishSettings: vi.fn(),
    datasets: vi.fn(),
    columns: vi.fn(),
    virtualDatasets: vi.fn(),
    virtualDataset: vi.fn(),
    csvSources: vi.fn(),
    map: vi.fn(),
    mapSalt: vi.fn(),
    session: vi.fn(),
    workspaces: vi.fn(),
    locationSettings: vi.fn(),
    locationSettingsList: vi.fn(),
    foundLocations: vi.fn(),
    downloadDataset: vi.fn(),
    uploadDataset: vi.fn(),
    uploadMap: vi.fn(),
    reconcile: vi.fn(),
    claim: vi.fn(),
    commit: vi.fn(),
    abort: vi.fn(),
    notify: vi.fn(),
  };
});

/** Shared Vitest mocks for located dashboard publication tests. */
export const locatedPublicationMocks = mocks;

function _cached(methods: Record<string, (params?: unknown) => unknown>) {
  const client = {
    ...methods,
    QueryKeys: Object.fromEntries(
      Object.keys(methods).map((name) => {
        return [
          name,
          (params?: unknown) => {
            return [name, params];
          },
        ];
      }),
    ),
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return methods;
        },
        withFetchQuery: () => {
          return methods;
        },
      };
    },
  };
  return client;
}

vi.mock("@lingui/core/macro", () => {
  return {
    msg: (strings: TemplateStringsArray, ...values: unknown[]) => {
      return { id: String.raw({ raw: strings }, ...values) };
    },
  };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notify };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {};
      },
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return { AuthClient: { getCurrentSession: mocks.session } };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return {
    WorkspaceClient: _cached({ getWorkspacesOfCurrentUser: mocks.workspaces }),
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _cached({ getAll: mocks.datasets }) };
});
vi.mock("@/clients/datasets/DatasetColumnClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DatasetColumnClient: buildCachedClientMock({
      clientName: "DatasetColumnClient",
      methods: { getAll: mocks.columns },
    }),
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: {
      ..._cached({
        getAll: mocks.virtualDatasets,
        getOne: mocks.virtualDataset,
      }),
      getClientName: () => {
        return "VirtualDatasetClient";
      },
    },
  };
});
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: _cached({ getAll: mocks.csvSources }) };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", () => {
  return {
    DictionaryBindingClient: _cached({
      getAll: async () => {
        return [];
      },
    }),
  };
});
vi.mock("@/clients/ontology/ConceptClient", () => {
  return {
    ConceptClient: _cached({
      getAll: async () => {
        return [];
      },
    }),
  };
});
vi.mock("@/clients/ontology/ConceptAttributeClient", () => {
  return {
    ConceptAttributeClient: {
      getAll: async () => {
        return [];
      },
    },
  };
});
vi.mock("@/clients/maps/AvaMapClient/AvaMapClient", () => {
  return {
    AvaMapClient: { getById: mocks.map, getJitterSalt: mocks.mapSalt },
  };
});
vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  async () => {
    const { buildCachedClientMock } =
      await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
    return {
      DatasetGeocodingBindingClient: {
        ...buildCachedClientMock({
          clientName: "DatasetGeocodingBindingClient",
          methods: { getByDatasetId: mocks.locationSettings },
        }),
        getAll: mocks.locationSettingsList,
      },
    };
  },
);
vi.mock(
  "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient",
  async () => {
    const { buildCachedClientMock } =
      await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
    return {
      GeocodedAddressClient: buildCachedClientMock({
        clientName: "GeocodedAddressClient",
        methods: { getAllByDatasetId: mocks.foundLocations },
      }),
    };
  },
);
vi.mock(
  "@/clients/storage/DatasetParquetStorageClient/DatasetParquetStorageClient",
  () => {
    return {
      DatasetParquetStorageClient: { downloadDataset: mocks.downloadDataset },
    };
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
  "@/clients/storage/PublicMapSnapshotStorageClient/PublicMapSnapshotStorageClient",
  () => {
    return {
      PublicMapSnapshotStorageClient: { uploadMapSnapshot: mocks.uploadMap },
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
      projectParquetBlob: (options: {
        columns: readonly string[];
        parquetBlob: Blob;
      }) => {
        return mocks.harness.current!.projectParquetBlob(options);
      },
      runRawQuery: (sql: string, options?: RawQueryOptions) => {
        return mocks.harness.current!.runRawQuery(sql, options);
      },
    },
  };
});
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
                return await mocks.acquire(ref.id);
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
