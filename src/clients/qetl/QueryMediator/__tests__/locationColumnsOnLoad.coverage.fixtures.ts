/**
 * Shared hoisted mocks, catalog fixtures, and mediator builders for located
 * dataset loading integration tests.
 */

import { MIMEType } from "@avandar/utils";
import { QueryClient } from "@tanstack/react-query";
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
import type { RelationCachePort } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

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

/** Hoisted mocks shared by located dataset loading integration tests. */
const {
  acquireMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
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
    dropTableViewAndFileMock: vi.fn(),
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

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      getTableOrViewNames: getTableOrViewNamesMock,
      loadCsv: loadCsvMock,
      loadParquet: loadParquetMock,
      projectParquetBlob: projectParquetBlobMock,
      runRawQuery: runRawQueryMock,
    },
  };
});

type TestRegistryOptions = Readonly<{
  getDataset: (id: Dataset.Id) => Promise<{ sourceType: string }>;
  getRawSql: (ref: { kind: "dataset"; id: Dataset.Id }) => Promise<string>;
  runParquetQuery: (query: {
    rawSql: string;
    datasetId: Dataset.Id;
  }) => Promise<{ parquetBlob: Blob; staleAt: number | undefined }>;
}>;

type TestAcquireRequest = {
  ref: { kind: "dataset"; id: Dataset.Id };
  columns: readonly string[] | "all";
};

/** Runs a virtual dataset's SQL, and hands any other dataset to the mock. */
async function _acquireTestRelation({
  options,
  request,
}: {
  options: TestRegistryOptions;
  request: TestAcquireRequest;
}) {
  const { ref } = request;
  const dataset = await options.getDataset(ref.id);
  if (dataset.sourceType === "virtual") {
    const rawSql = await options.getRawSql(ref);
    const nested = await options.runParquetQuery({ rawSql, datasetId: ref.id });
    return {
      ref,
      parquetBlob: nested.parquetBlob,
      sourceVersion: undefined,
      maxAgeMs: undefined,
    };
  }
  return await acquireMock(request, dataset);
}

vi.mock("@/clients/qetl/wrappers/createDefaultRegistry", () => {
  return {
    createDefaultRegistry: (options: TestRegistryOptions) => {
      return {
        resolve: () => {
          return {
            name: "test-wrapper",
            acquire: async (request: TestAcquireRequest) => {
              return await _acquireTestRelation({ options, request });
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

vi.mock("@/clients/dataDictionaries/DictionaryBindingClient", async () => {
  return (
    await import("@/lib/dataDictionaries/loadColumnReplacements/__tests__/noDictionaryBindingsClient")
  ).NO_DICTIONARY_BINDINGS_CLIENT_MODULE;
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
  relationCache: RelationCachePort;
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
        workspaceEpoch:
          LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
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
  dropTableViewAndFileMock.mockResolvedValue(undefined);
  LocationReadScope.setDependenciesForTest({
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
  });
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

/** Installs a 6-minute online `QueryClient` on location scope and reads. */
export function installTimedLocationQueryClient(): QueryClient {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 6 * 60 * 1000, retry: false } },
  });
  LocationReadScope.setDependenciesForTest({
    queryClient,
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
  });
  CatalogReads.setDependenciesForTest({
    queryClient,
    isOnline: () => {
      return true;
    },
  });
  return queryClient;
}

/** Writes one dataset Parquet payload into `options.cache` for tests. */
export async function writeCachedLocatedBlob(
  options: Readonly<{
    cache: InMemoryRelationCache;
    principal: PrincipalKey;
    payload: Blob;
  }>,
): Promise<void> {
  await options.cache.write({
    identity: {
      principal: options.principal,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: options.payload,
    staleAt: undefined,
  });
}

export {
  acquireMock,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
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
