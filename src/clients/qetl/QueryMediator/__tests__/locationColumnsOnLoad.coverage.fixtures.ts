/**
 * Shared hoisted mocks, catalog fixtures, and mediator builders for located
 * dataset loading integration tests.
 */

import { MIMEType } from "@avandar/utils";
import { vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { PrincipalKey } from "$/models/relations/RelationCacheKey/RelationCacheKey.types";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { QueryClient } from "@tanstack/react-query";

/** Additional physical column ID so `latitude` expands to a finite subset. */
export const LOCATED_NOTES_COLUMN_ID =
  "33333333-3333-4333-8333-333333333306" as DatasetColumn.Id;

/** Second dataset ID for multi-dataset and lease-scoping tests. */
export const EXTRA_LEASE_DATASET_ID =
  "22222222-2222-4222-8222-222222222299" as Dataset.Id;

/** Virtual dataset ID for nested query and definition preservation tests. */
export const VIRTUAL_LOCATED_DATASET_ID =
  "22222222-2222-4222-8222-222222222288" as Dataset.Id;

/** Default parquet blob returned by mocked acquisition. */
export const ACQUIRED_PARQUET_BLOB = new Blob(["acquired-physical-parquet"], {
  type: MIMEType.APPLICATION_PARQUET,
});

const {
  acquireMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  googleSheetsSourceGetAllMock,
  loadCsvMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  postgresSourceGetAllMock,
  projectParquetBlobMock,
  runRawQueryMock,
  virtualSourceGetAllMock,
} = vi.hoisted(() => {
  return {
    acquireMock: vi.fn(),
    csvSourceGetAllMock: vi.fn(),
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    foundLocationsGetAllByDatasetIdMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    googleSheetsSourceGetAllMock: vi.fn(),
    loadCsvMock: vi.fn(),
    loadParquetMock: vi.fn(),
    locationSettingsGetByDatasetIdMock: vi.fn(),
    postgresSourceGetAllMock: vi.fn(),
    projectParquetBlobMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    virtualSourceGetAllMock: vi.fn(),
  };
});

type QueryCache = Pick<QueryClient, "ensureQueryData" | "fetchQuery">;
type MockQueryFn = (params?: unknown) => Promise<unknown>;

function _cachedGetAll(getAll: unknown) {
  return {
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return { getAll };
        },
      };
    },
  };
}

function _buildCachedClientMock<Methods extends Record<string, MockQueryFn>>(
  options: Readonly<{ clientName: string; methods: Methods }>,
) {
  const entries = Object.entries(options.methods);
  const queryKeys = Object.fromEntries(
    entries.map(([methodName]) => {
      return [
        methodName,
        (params?: unknown) => {
          return [options.clientName, methodName, params];
        },
      ];
    }),
  );
  const wrapMethods = (read: QueryCache["fetchQuery"]) => {
    return Object.fromEntries(
      entries.map(([methodName, fn]) => {
        return [
          methodName,
          (params?: unknown) => {
            return read({
              queryKey: [options.clientName, methodName, params],
              queryFn: () => {
                return fn(params);
              },
            });
          },
        ];
      }),
    );
  };
  return {
    ...options.methods,
    QueryKeys: queryKeys,
    withCache: (queryClient: QueryCache) => {
      return {
        withEnsureQueryData: () => {
          return wrapMethods(queryClient.ensureQueryData.bind(queryClient));
        },
        withFetchQuery: () => {
          return wrapMethods(queryClient.fetchQuery.bind(queryClient));
        },
      };
    },
  };
}

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: vi.fn(),
      getTableOrViewNames: getTableOrViewNamesMock,
      loadCsv: loadCsvMock,
      loadParquet: loadParquetMock,
      projectParquetBlob: projectParquetBlobMock,
      runRawQuery: runRawQueryMock,
    },
  };
});

vi.mock("@/clients/qetl/wrappers/createDefaultRegistry", () => {
  return {
    createDefaultRegistry: (options: {
      getDataset: (id: Dataset.Id) => Promise<{ sourceType: string }>;
      getRawSql: (ref: { kind: "dataset"; id: Dataset.Id }) => Promise<string>;
      runParquetQuery: (query: {
        rawSql: string;
      }) => Promise<{ parquetBlob: Blob; staleAt: number | undefined }>;
    }) => {
      return {
        resolve: (ref: { kind: "dataset"; id: Dataset.Id }) => {
          return {
            name: "test-wrapper",
            acquire: async (request: {
              ref: { kind: "dataset"; id: Dataset.Id };
              columns: readonly string[] | "all";
            }) => {
              const dataset = await options.getDataset(ref.id);
              if (dataset.sourceType === "virtual") {
                const rawSql = await options.getRawSql(ref);
                const nested = await options.runParquetQuery({ rawSql });
                return {
                  ref,
                  parquetBlob: nested.parquetBlob,
                  sourceVersion: undefined,
                  maxAgeMs: undefined,
                };
              }
              return await acquireMock(request, dataset);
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
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _cachedGetAll(datasetGetAllMock) };
});

vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: _cachedGetAll(csvSourceGetAllMock) };
});

vi.mock("@/clients/datasets/source-datasets/GoogleSheetsDatasetClient", () => {
  return {
    GoogleSheetsDatasetClient: _cachedGetAll(googleSheetsSourceGetAllMock),
  };
});

vi.mock("@/clients/datasets/source-datasets/PostgresTableDatasetClient", () => {
  return {
    PostgresTableDatasetClient: _cachedGetAll(postgresSourceGetAllMock),
  };
});

vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: _cachedGetAll(virtualSourceGetAllMock) };
});

vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return {
    DatasetColumnClient: _buildCachedClientMock({
      clientName: "DatasetColumnClient",
      methods: { getAll: datasetColumnGetAllMock },
    }),
  };
});

vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
});

vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  () => {
    return {
      DatasetGeocodingBindingClient: _buildCachedClientMock({
        clientName: "DatasetGeocodingBindingClient",
        methods: { getByDatasetId: locationSettingsGetByDatasetIdMock },
      }),
    };
  },
);

vi.mock("@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient", () => {
  return {
    GeocodedAddressClient: _buildCachedClientMock({
      clientName: "GeocodedAddressClient",
      methods: { getAllByDatasetId: foundLocationsGetAllByDatasetIdMock },
    }),
  };
});

/** Builds located dataset columns with an extra physical `notes` column. */
export function makeLocatedColumnsWithNotes(
  datasetId: Dataset.Id = LOCATED_DATASET_ID,
): DatasetColumn.T[] {
  return [
    ...makeLocatedColumnsForTest({ datasetId }),
    makeLocatedColumnForTest({
      id: LOCATED_NOTES_COLUMN_ID,
      datasetId,
      originalName: "notes",
      name: "notes",
      columnIdx: 5,
    }),
  ];
}

/** Options accepted by `createLocatedWorkspaceMediator`. */
export type CreateLocatedWorkspaceMediatorOptions = {
  relationCache: InMemoryRelationCache;
  getQueryDependencies: QetlRunnerOptions["getQueryDependencies"];
  getDuckDbLeaseDatasetIds?: QetlRunnerOptions["getDuckDbLeaseDatasetIds"];
  assertQueryDependencies?: QetlRunnerOptions["assertQueryDependencies"];
  planConceptRelations?: QetlRunnerOptions["planConceptRelations"];
  datasetColumnSource?: QetlRunnerOptions["datasetColumnSource"];
  principalKey?: PrincipalKey;
  omitWorkspaceAuthorization?: boolean;
};

/** Creates a verified workspace mediator using the shared location scope. */
export async function createLocatedWorkspaceMediator(
  options: Readonly<CreateLocatedWorkspaceMediatorOptions>,
): Promise<IQueryMediator> {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  const workspaceAuthorization = options.omitWorkspaceAuthorization
    ? undefined
    : {
        userId: LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch: LocationReadScope.getWorkspaceEpoch(
          LOCATED_WORKSPACE_ID,
        ),
      };
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization,
      getQueryDependencies: options.getQueryDependencies,
      getDuckDbLeaseDatasetIds: options.getDuckDbLeaseDatasetIds,
      assertQueryDependencies: options.assertQueryDependencies,
      planConceptRelations: options.planConceptRelations,
      datasetColumnSource: options.datasetColumnSource,
      relationCache: options.relationCache,
      principalKey: options.principalKey ?? LOCATED_PRINCIPAL_KEY,
    },
  });
}

/** Resets all mocks, caches, and location scope state for one test. */
export function resetLocatedCoverageTestState(): InMemoryRelationCache {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  const relationCache = createInMemoryRelationCache();
  getTableOrViewNamesMock.mockResolvedValue([]);
  datasetGetAllMock.mockResolvedValue([]);
  csvSourceGetAllMock.mockResolvedValue([]);
  googleSheetsSourceGetAllMock.mockResolvedValue([]);
  postgresSourceGetAllMock.mockResolvedValue([]);
  virtualSourceGetAllMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue(makeLocatedColumnsWithNotes());
  locationSettingsGetByDatasetIdMock.mockResolvedValue(
    makeLocationSettingsForTest(),
  );
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
    makeFoundLocationForTest(),
  ]);
  loadCsvMock.mockResolvedValue({});
  loadParquetMock.mockResolvedValue({ locationLoadStatus: "joined" });
  projectParquetBlobMock.mockImplementation(
    async ({ parquetBlob }: { parquetBlob: Blob }) => {
      return parquetBlob;
    },
  );
  acquireMock.mockResolvedValue({
    ref: { kind: "dataset", id: LOCATED_DATASET_ID },
    parquetBlob: ACQUIRED_PARQUET_BLOB,
    sourceVersion: undefined,
    maxAgeMs: undefined,
  });
  runRawQueryMock.mockResolvedValue({ data: [] });
  return relationCache;
}

export {
  acquireMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  googleSheetsSourceGetAllMock,
  loadCsvMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  postgresSourceGetAllMock,
  projectParquetBlobMock,
  runRawQueryMock,
  virtualSourceGetAllMock,
};
