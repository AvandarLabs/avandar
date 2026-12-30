/**
 * Integration tests verifying real `QueryMediator` executions preserve
 * in-flight no-settings queries across unchanged same-session auth and
 * reconnect events while aborting and dropping views on genuine session
 * replacement or joined desktop mirror refreshes.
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
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const JOINED_DATASET_ID =
  "22222222-2222-4222-8222-222222222299" as Dataset.Id;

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
  datasetColumnGetAllMock,
  dropTableViewAndFileMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  runRawQueryMock,
} = vi.hoisted(() => {
  return {
    datasetColumnGetAllMock: vi.fn(),
    dropTableViewAndFileMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    loadParquetMock: vi.fn(),
    runRawQueryMock: vi.fn(),
  };
});

function _emptyCachedGetAll() {
  return {
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return {
            getAll: async () => {
              return [];
            },
          };
        },
      };
    },
  };
}

function _createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      getTableOrViewNames: getTableOrViewNamesMock,
      loadParquet: loadParquetMock,
      projectParquetBlob: async ({ parquetBlob }: { parquetBlob: Blob }) => {
        return parquetBlob;
      },
      runRawQuery: runRawQueryMock,
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _emptyCachedGetAll() };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: { getById: vi.fn(), ..._emptyCachedGetAll() },
  };
});

vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: _emptyCachedGetAll() };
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

vi.mock("@/clients/dataDictionaries/DataDictionaryCodeListClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DataDictionaryCodeListClient: buildCachedClientMock({
      clientName: "DataDictionaryCodeListClient",
      methods: {
        getAll: async () => {
          return [];
        },
      },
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
        methods: {
          getAll: async () => {
            return [];
          },
          getByDatasetId: async () => {
            return undefined;
          },
          getOne: async () => {
            return undefined;
          },
        },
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
        methods: {
          getAllByDatasetId: async () => {
            return [];
          },
        },
      }),
    };
  },
);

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
        workspaceEpoch:
          LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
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
  LocationReadScope.onAuthChange("INITIAL_SESSION", LOCATED_USER_ID, {
    sessionId: "sess-1",
  });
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
  dropTableViewAndFileMock.mockResolvedValue(undefined);
  getTableOrViewNamesMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue([...UNCONFIGURED_COLUMNS]);
  loadParquetMock.mockResolvedValue({});
  runRawQueryMock.mockResolvedValue({
    data: [{ street_name: "221B Baker St" }],
  });
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator same-session auth and reconnect stability", () => {
  it("keeps in-flight no-settings queries running with zero view drops and zero extra reloads across unchanged SIGNED_IN, TOKEN_REFRESHED, and online reconnect", async () => {
    const queryStarted = _createDeferred<void>();
    const finishRawQuery = _createDeferred<{
      data: ReadonlyArray<Readonly<{ street_name: string }>>;
    }>();
    runRawQueryMock.mockImplementationOnce(() => {
      queryStarted.resolve();
      return finishRawQuery.promise;
    });
    const mediator = _createWorkspaceMediator();
    const rawSql = `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`;

    const firstQuery = mediator.runQuery({ rawSql });
    await queryStarted.promise;

    LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID, {
      sessionId: "sess-1",
    });
    LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
      sessionId: "sess-1",
    });
    LocationReadScope.onReconnect();

    finishRawQuery.resolve({ data: [{ street_name: "221B Baker St" }] });
    await expect(firstQuery).resolves.toEqual({
      data: [{ street_name: "221B Baker St" }],
    });
    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    // Follow-up query on the unchanged no-settings dataset reuses the loaded
    // view without a second loadParquet after reconnect revalidation.
    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    await expect(mediator.runQuery({ rawSql })).resolves.toEqual({
      data: [{ street_name: "221B Baker St" }],
    });
    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("aborts an in-flight query and drops views on genuine same-user re-authentication with a new sessionId", async () => {
    const queryStarted = _createDeferred<void>();
    const finishRawQuery = _createDeferred<{
      data: ReadonlyArray<Readonly<{ street_name: string }>>;
    }>();
    runRawQueryMock.mockImplementationOnce(() => {
      queryStarted.resolve();
      return finishRawQuery.promise;
    });
    const mediator = _createWorkspaceMediator();
    const rawSql = `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`;

    const inFlightQuery = mediator.runQuery({ rawSql });
    await queryStarted.promise;

    LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
      sessionId: "sess-2",
    });
    finishRawQuery.resolve({ data: [{ street_name: "221B Baker St" }] });

    await expect(inFlightQuery).rejects.toMatchObject({
      name: LocationReadScopeError.name,
      code: "session-generation-mismatch",
    });
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: LOCATED_DATASET_ID }),
    );
  });

  it("retires tracked joined views on mirrorRefreshed without dropping or reloading an ordinary unjoined dataset", async () => {
    const mediator = _createWorkspaceMediator();
    const rawSql = `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`;
    await mediator.runQuery({ rawSql });
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    const joinedTicket = LocationReadScope.capture({
      userId: LOCATED_USER_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
      datasetId: JOINED_DATASET_ID,
    });
    LocationReadScope.trackJoinedDataset({
      datasetId: JOINED_DATASET_ID,
      ticket: joinedTicket,
    });

    LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
      mirrorRefreshed: true,
    });
    await LocationReadScope.flushPendingCleanups();

    expect(dropTableViewAndFileMock).toHaveBeenCalledTimes(1);
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: JOINED_DATASET_ID }),
    );

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    await expect(mediator.runQuery({ rawSql })).resolves.toEqual({
      data: [{ street_name: "221B Baker St" }],
    });
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });
});
