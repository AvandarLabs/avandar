/**
 * Shared hoisted mocks, dataset fixtures, and mediator helpers for the
 * executed Node DuckDB location refresh integration suite.
 */

import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import {
  EXECUTED_COLUMNS,
  EXECUTED_DATASETS_BY_ID,
  VIRTUAL_DATASET_ID,
  VIRTUAL_SQL,
} from "@/clients/__tests__/locationRefresh.executed.data";
import { createNodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { withDuckDb } from "../../../tests/integration/queries/executedDuckDb";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type {
  DuckDbLoadParquetOptions,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

/** Hoisted mocks forwarding DuckDB operations to the active Node DuckDB. */
const {
  acquireMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  harnessRef,
  loadParquetSpy,
  locationSettingsGetByDatasetIdMock,
  virtualSourceGetAllMock,
} = vi.hoisted(() => {
  return {
    acquireMock: vi.fn(),
    csvSourceGetAllMock: vi.fn(),
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    foundLocationsGetAllByDatasetIdMock: vi.fn(),
    harnessRef: { current: undefined as NodeDuckDbHarness | undefined },
    loadParquetSpy: vi.fn(),
    locationSettingsGetByDatasetIdMock: vi.fn(),
    virtualSourceGetAllMock: vi.fn(),
  };
});

function _cachedGetAll({
  clientName,
  getAll,
}: Readonly<{ clientName: string; getAll: unknown }>) {
  return {
    QueryKeys: {
      getAll: (params?: unknown) => {
        return [clientName, "getAll", params];
      },
      getById: (params: unknown) => {
        return [clientName, "getById", params];
      },
    },
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return { getAll };
        },
      };
    },
  };
}

vi.mock("@lingui/core/macro", () => {
  return {
    msg: (strings: TemplateStringsArray, ...values: unknown[]) => {
      return { id: String.raw({ raw: strings }, ...values) };
    },
  };
});
vi.mock("@lingui/react/macro", () => {
  return { Plural: vi.fn(), Trans: vi.fn(), useLingui: vi.fn() };
});
vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: (
        options: Parameters<NodeDuckDbHarness["dropTableViewAndFile"]>[0],
      ) => {
        return harnessRef.current!.dropTableViewAndFile(options);
      },
      getTableOrViewNames: () => {
        return harnessRef.current!.getTableOrViewNames();
      },
      loadParquet: (options: Readonly<DuckDbLoadParquetOptions>) => {
        loadParquetSpy(options);
        return harnessRef.current!.loadParquet(options);
      },
      projectParquetBlob: (options: {
        columns: readonly string[];
        parquetBlob: Blob;
      }) => {
        return harnessRef.current!.projectParquetBlob(options);
      },
      runRawQuery: (sql: string, options?: RawQueryOptions) => {
        return harnessRef.current!.runRawQuery(sql, options);
      },
    },
  };
});

type ExecutedTestRegistryOptions = Readonly<{
  getDataset: (id: Dataset.Id) => Promise<{ sourceType: string }>;
  getRawSql: (ref: { kind: "dataset"; id: Dataset.Id }) => Promise<string>;
  runParquetQuery: (query: {
    rawSql: string;
    datasetId: Dataset.Id;
  }) => Promise<{ parquetBlob: Blob; staleAt: number | undefined }>;
}>;

function _createExecutedTestRegistry(options: ExecutedTestRegistryOptions) {
  return {
    resolve: (ref: { kind: "dataset"; id: Dataset.Id }) => {
      return {
        name: "executed-test-wrapper",
        acquire: async (request: {
          ref: { kind: "dataset"; id: Dataset.Id };
          columns: readonly string[] | "all";
        }) => {
          const dataset = await options.getDataset(ref.id);
          if (dataset.sourceType !== "virtual") {
            return await acquireMock(request, dataset);
          }
          const nested = await options.runParquetQuery({
            rawSql: await options.getRawSql(ref),
            datasetId: ref.id,
          });
          return {
            ref,
            parquetBlob: nested.parquetBlob,
            sourceVersion: undefined,
            maxAgeMs:
              nested.staleAt === undefined
                ? undefined
                : Math.max(0, nested.staleAt - Date.now()),
          };
        },
      };
    },
    resolveAll: () => {
      return { resolved: [], unresolved: [] };
    },
    wrappers: () => {
      return [];
    },
  };
}

vi.mock("@/clients/qetl/wrappers/createDefaultRegistry", () => {
  return { createDefaultRegistry: _createExecutedTestRegistry };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: _cachedGetAll({
      clientName: "DatasetClient",
      getAll: datasetGetAllMock,
    }),
  };
});
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return {
    CsvFileDatasetClient: _cachedGetAll({
      clientName: "CsvFileDatasetClient",
      getAll: csvSourceGetAllMock,
    }),
  };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return {
    VirtualDatasetClient: _cachedGetAll({
      clientName: "VirtualDatasetClient",
      getAll: virtualSourceGetAllMock,
    }),
  };
});
vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
});
vi.mock("@/clients/datasets/DatasetColumnClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DatasetColumnClient: buildCachedClientMock({
      clientName: "DatasetColumnClient",
      methods: { getAll: datasetColumnGetAllMock },
    }),
  };
});
vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  async () => {
    const { buildCachedClientMock } =
      await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
    return {
      DatasetGeocodingBindingClient: buildCachedClientMock({
        clientName: "DatasetGeocodingBindingClient",
        methods: { getByDatasetId: locationSettingsGetByDatasetIdMock },
      }),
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
        methods: { getAllByDatasetId: foundLocationsGetAllByDatasetIdMock },
      }),
    };
  },
);

/** Creates a verified workspace mediator backed by `relationCache`. */
export async function createExecutedLocationMediator(
  relationCache: InMemoryRelationCache,
): Promise<IQueryMediator> {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId: LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch:
          LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
      },
      getQueryDependencies: async (rawSql) => {
        return rawSql.includes(VIRTUAL_DATASET_ID)
          ? [VIRTUAL_DATASET_ID]
          : [LOCATED_DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [LOCATED_DATASET_ID, VIRTUAL_DATASET_ID];
      },
      relationCache,
      principalKey: LOCATED_PRINCIPAL_KEY,
    },
  });
}

function _configureExecutedLocationScope(): void {
  const locationQueryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 6 * 60 * 1000, retry: false },
    },
  });
  LocationReadScope.setDependenciesForTest({
    queryClient: locationQueryClient,
    duckDbClient: {
      dropTableViewAndFile: (options) => {
        return harnessRef.current!.dropTableViewAndFile(options);
      },
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient: locationQueryClient,
    isOnline: () => {
      return true;
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
}

function _configureExecutedDatasetSources(): void {
  datasetGetAllMock.mockImplementation(
    async (filter?: { where?: { id?: { in?: readonly string[] } } }) => {
      return (filter?.where?.id?.in ?? []).flatMap((id) => {
        const record = EXECUTED_DATASETS_BY_ID[id];
        return record === undefined ? [] : [record];
      });
    },
  );
  csvSourceGetAllMock.mockResolvedValue([{ datasetId: LOCATED_DATASET_ID }]);
  virtualSourceGetAllMock.mockResolvedValue([
    { datasetId: VIRTUAL_DATASET_ID, rawSql: VIRTUAL_SQL },
  ]);
  datasetColumnGetAllMock.mockResolvedValue([...EXECUTED_COLUMNS]);
  locationSettingsGetByDatasetIdMock.mockImplementation(
    async (params: Readonly<{ datasetId: string }>) => {
      return params.datasetId === LOCATED_DATASET_ID
        ? makeLocationSettingsForTest()
        : undefined;
    },
  );
}

/** Resets mocks, caches, and default base + virtual source definitions. */
export function resetExecutedLocationRefreshState(): void {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  _configureExecutedLocationScope();
  _configureExecutedDatasetSources();
}

/** Runs `run` against a fresh in-memory Node DuckDB harness and cleans up. */
export async function runWithExecutedNodeDuckDb(
  run: (options: {
    harness: NodeDuckDbHarness;
    relationCache: InMemoryRelationCache;
  }) => Promise<void>,
): Promise<void> {
  await withDuckDb(async (connection) => {
    const harness = await createNodeDuckDbHarness(connection);
    harnessRef.current = harness;
    const relationCache = createInMemoryRelationCache();
    try {
      await run({ harness, relationCache });
    } finally {
      harnessRef.current = undefined;
      harness.cleanup();
    }
  });
}

export {
  BASE_TTL_MS,
  makeLocationRowsSqlFromRowTuples,
  makeLocationRowsSqlFromRowTuples as buildLocationRowsSql,
  KNOWN_FOUND_LOCATION,
  KNOWN_ROW_SQL,
  NEW_ROW_SQL,
  REMOVED_FOUND_LOCATION,
  REMOVED_ROW_SQL,
  VIRTUAL_DATASET_ID,
} from "@/clients/__tests__/locationRefresh.executed.data";

export {
  acquireMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  loadParquetSpy,
  locationSettingsGetByDatasetIdMock,
  virtualSourceGetAllMock,
};
