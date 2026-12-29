/**
 * Integration controls for loading datasets through the real `QueryMediator`
 * when location settings are absent or fail to load cold.
 */

import { MIMEType } from "@avandar/utils";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import {
  getColumnReplacementsFromColumns,
  getProjectionKey,
} from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { QueryClient } from "@tanstack/react-query";

const SEEDED_PARQUET_BLOB = new Blob(["seeded-physical-parquet"], {
  type: MIMEType.APPLICATION_PARQUET,
});

const UNCONFIGURED_COLUMNS: readonly DatasetColumn.T[] = [
  makeLocatedColumnForTest({
    id: LOCATED_STREET_COLUMN_ID,
    originalName: "street",
    name: "street_name",
    columnIdx: 0,
  }),
  makeLocatedColumnForTest({
    id: LOCATED_CITY_COLUMN_ID,
    originalName: "city",
    name: "city",
    columnIdx: 1,
  }),
];

const {
  codeListsGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  localDatasetGetAllMock,
  locationSettingsGetAllMock,
  locationSettingsGetByDatasetIdMock,
  locationSettingsGetOneMock,
  projectParquetBlobMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
} = vi.hoisted(() => {
  return {
    codeListsGetAllMock: vi.fn(),
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    foundLocationsGetAllByDatasetIdMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    loadParquetMock: vi.fn(),
    localDatasetGetAllMock: vi.fn(),
    locationSettingsGetAllMock: vi.fn(),
    locationSettingsGetByDatasetIdMock: vi.fn(),
    locationSettingsGetOneMock: vi.fn(),
    projectParquetBlobMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    sourceDatasetGetAllMock: vi.fn(),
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
      loadParquet: loadParquetMock,
      projectParquetBlob: projectParquetBlobMock,
      runRawQuery: runRawQueryMock,
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _cachedGetAll(datasetGetAllMock) };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      getById: vi.fn(),
      ..._cachedGetAll(localDatasetGetAllMock),
    },
  };
});

vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: _cachedGetAll(sourceDatasetGetAllMock) };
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

vi.mock("@/clients/dataDictionaries/DataDictionaryCodeListClient", () => {
  return {
    DataDictionaryCodeListClient: _buildCachedClientMock({
      clientName: "DataDictionaryCodeListClient",
      methods: { getAll: codeListsGetAllMock },
    }),
  };
});

vi.mock(
  "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient",
  () => {
    return {
      DatasetGeocodingBindingClient: _buildCachedClientMock({
        clientName: "DatasetGeocodingBindingClient",
        methods: {
          getAll: locationSettingsGetAllMock,
          getByDatasetId: locationSettingsGetByDatasetIdMock,
          getOne: locationSettingsGetOneMock,
        },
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

vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions")
      >();
    return {
      ...original,
      getVirtualRelationDefinitions: async () => {
        return {};
      },
    };
  },
);

let QueryMediatorFactory: typeof QueryMediatorFactoryType;
let relationCache: InMemoryRelationCache;

function _createWorkspaceMediator() {
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId: LOCATED_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch: LocationReadScope.getWorkspaceEpoch(
          LOCATED_WORKSPACE_ID,
        ),
      },
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [LOCATED_DATASET_ID];
      },
      relationCache,
      principalKey: LOCATED_PRINCIPAL_KEY,
    },
  });
}

function _assertUnconfiguredLoad(options: {
  rawSql: string;
  result: unknown;
}): void {
  expect(loadParquetMock).toHaveBeenCalledTimes(1);
  const load = loadParquetMock.mock.calls[0]?.[0] as Record<string, unknown>;
  expect(Object.keys(load).sort()).toEqual([
    "blob",
    "columnReplacements",
    "datasetDuckDbLease",
    "tableName",
  ]);
  expect(load.tableName).toBe(LOCATED_DATASET_ID);
  expect(load.blob).toBe(SEEDED_PARQUET_BLOB);
  expect(load.columnReplacements).toEqual({
    street: {
      originalName: "street",
      alias: "street_name",
      dataType: undefined,
    },
  });
  expect(runRawQueryMock).toHaveBeenCalledTimes(1);
  expect(runRawQueryMock).toHaveBeenCalledWith(
    options.rawSql,
    expect.objectContaining({ datasetDuckDbLease: load.datasetDuckDbLease }),
  );
  expect(options.result).toEqual({
    data: [{ street_name: "221B Baker St" }],
  });
  expect(foundLocationsGetAllByDatasetIdMock).not.toHaveBeenCalled();
}

beforeAll(async () => {
  ({ QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator"));
});

beforeEach(async () => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  QueryableRelationColumns.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  relationCache = createInMemoryRelationCache();
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: SEEDED_PARQUET_BLOB,
    staleAt: undefined,
  });
  getTableOrViewNamesMock.mockResolvedValue([]);
  datasetGetAllMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue([...UNCONFIGURED_COLUMNS]);
  codeListsGetAllMock.mockResolvedValue([]);
  localDatasetGetAllMock.mockResolvedValue([]);
  sourceDatasetGetAllMock.mockResolvedValue([]);
  locationSettingsGetAllMock.mockResolvedValue([]);
  locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
  locationSettingsGetOneMock.mockResolvedValue(undefined);
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([]);
  loadParquetMock.mockResolvedValue({});
  projectParquetBlobMock.mockImplementation(
    async ({ parquetBlob }: { parquetBlob: Blob }) => {
      return parquetBlob;
    },
  );
  runRawQueryMock.mockResolvedValue({
    data: [{ street_name: "221B Baker St" }],
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator unconfigured dataset loads", () => {
  it("loads original renames with the base projection key and skips found reads when a dataset has no location settings", async () => {
    const rememberSpy = vi.spyOn(QueryableRelationColumns, "remember");
    const mediator = _createWorkspaceMediator();
    const rawSql = `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`;

    const result = await mediator.runQuery({ rawSql });

    _assertUnconfiguredLoad({ rawSql, result });
    const expectedProjectionKey = getProjectionKey(
      getColumnReplacementsFromColumns(UNCONFIGURED_COLUMNS),
    );
    expect(rememberSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetId: LOCATED_DATASET_ID,
        projectionKey: expectedProjectionKey,
      }),
    );
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: LOCATED_DATASET_ID,
        projectionKey: expectedProjectionKey,
      }),
    ).toBe(true);
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: LOCATED_DATASET_ID,
        projectionKey: `${expectedProjectionKey}:different`,
      }),
    ).toBe(false);
  });

  it("loads original renames and skips found reads when cold settings fail with no location settings cached", async () => {
    const settingsError = new Error("Failed to fetch location settings");
    locationSettingsGetAllMock.mockRejectedValue(settingsError);
    locationSettingsGetByDatasetIdMock.mockRejectedValue(settingsError);
    locationSettingsGetOneMock.mockRejectedValue(settingsError);
    const mediator = _createWorkspaceMediator();
    const rawSql = `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`;

    const result = await mediator.runQuery({ rawSql });

    _assertUnconfiguredLoad({ rawSql, result });
  });
});
