/**
 * Integration tests verifying real `QueryMediator` executions preserve
 * in-flight no-settings queries across unchanged same-session auth, desktop
 * mirror refreshes, and reconnect events while aborting and dropping views on
 * genuine session replacement or joined desktop mirror refreshes.
 */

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
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  captureLocatedDatasetTicket,
  createSameSessionCatalogAuthDeps,
  createSameSessionWorkspaceMediator,
  createSeededUnconfiguredRelationCache,
  JOINED_DATASET_ID,
  STREET_QUERY_RESULT,
  STREET_QUERY_SQL,
  suspendNextRawQuery,
  UNCONFIGURED_COLUMNS,
} from "@/clients/qetl/QueryMediator/__tests__/locationSameSessionAuth.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const {
  bindingGetByDatasetIdMock,
  datasetColumnGetAllMock,
  dropTableViewAndFileMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  runRawQueryMock,
} = vi.hoisted(() => {
  return {
    bindingGetByDatasetIdMock: vi.fn(),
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
          getByDatasetId: bindingGetByDatasetIdMock,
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
  return createSameSessionWorkspaceMediator({
    queryMediatorFactory: QueryMediatorFactory,
    relationCache,
  });
}

async function _runSuspendedUnboundQuery(
  options: Readonly<{
    mediator?: ReturnType<typeof _createWorkspaceMediator>;
    onSuspended: () => void;
  }>,
): Promise<void> {
  const { queryStarted, finishRawQuery } = suspendNextRawQuery(runRawQueryMock);
  const mediator = options.mediator ?? _createWorkspaceMediator();
  const query = mediator.runQuery({ rawSql: STREET_QUERY_SQL });
  await queryStarted.promise;
  options.onSuspended();
  finishRawQuery.resolve(STREET_QUERY_RESULT);
  await expect(query).resolves.toEqual(STREET_QUERY_RESULT);
}

async function _assertUnboundProofSurvivesThenInvalidatesOnRebind(
  onSuspended: () => void,
): Promise<void> {
  const ticket = captureLocatedDatasetTicket();
  const unboundRead = await CatalogReads.readGeocodingBindingWithProof(ticket);
  expect(unboundRead.binding).toBeNull();

  await _runSuspendedUnboundQuery({ onSuspended });
  await LocationReadScope.flushPendingCleanups();
  expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
  expect(loadParquetMock).toHaveBeenCalledTimes(1);
  expect(LocationSnapshots.isConsumptionProofCurrent(unboundRead.proof)).toBe(
    true,
  );

  bindingGetByDatasetIdMock.mockResolvedValueOnce(
    makeLocationSettingsForTest(),
  );
  await CatalogReads.readGeocodingBindingWithProof(ticket);
  expect(LocationSnapshots.isConsumptionProofCurrent(unboundRead.proof)).toBe(
    false,
  );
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
  CatalogReads.setDependenciesForTest(createSameSessionCatalogAuthDeps());
  LocationReadScope.onAuthChange("INITIAL_SESSION", LOCATED_USER_ID, {
    sessionId: "sess-1",
  });
  relationCache = await createSeededUnconfiguredRelationCache();
  bindingGetByDatasetIdMock.mockResolvedValue(undefined);
  dropTableViewAndFileMock.mockResolvedValue(undefined);
  getTableOrViewNamesMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue([...UNCONFIGURED_COLUMNS]);
  loadParquetMock.mockResolvedValue({});
  runRawQueryMock.mockResolvedValue(STREET_QUERY_RESULT);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator same-session auth and reconnect stability", () => {
  it("keeps in-flight no-settings queries running with zero view drops and zero extra reloads across unchanged SIGNED_IN, TOKEN_REFRESHED, and online reconnect", async () => {
    const mediator = _createWorkspaceMediator();
    await _runSuspendedUnboundQuery({
      mediator,
      onSuspended: () => {
        LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID, {
          sessionId: "sess-1",
        });
        LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
          sessionId: "sess-1",
        });
        LocationReadScope.onReconnect();
      },
    });
    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    await expect(
      mediator.runQuery({ rawSql: STREET_QUERY_SQL }),
    ).resolves.toEqual(STREET_QUERY_RESULT);
    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("aborts an in-flight query and drops views on genuine same-user re-authentication with a new sessionId", async () => {
    const { queryStarted, finishRawQuery } =
      suspendNextRawQuery(runRawQueryMock);
    const mediator = _createWorkspaceMediator();

    const inFlightQuery = mediator.runQuery({ rawSql: STREET_QUERY_SQL });
    await queryStarted.promise;

    LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
      sessionId: "sess-2",
    });
    finishRawQuery.resolve(STREET_QUERY_RESULT);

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
    await mediator.runQuery({ rawSql: STREET_QUERY_SQL });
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
    await expect(
      mediator.runQuery({ rawSql: STREET_QUERY_SQL }),
    ).resolves.toEqual(STREET_QUERY_RESULT);
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("keeps an in-flight ordinary unbound query intact across mirrorRefreshed and preserves subsequent reconnect stability", async () => {
    const mediator = _createWorkspaceMediator();
    await _runSuspendedUnboundQuery({
      mediator,
      onSuspended: () => {
        LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
          mirrorRefreshed: true,
        });
      },
    });
    await LocationReadScope.flushPendingCleanups();
    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    await _runSuspendedUnboundQuery({
      mediator,
      onSuspended: () => {
        LocationReadScope.onReconnect();
      },
    });
    expect(dropTableViewAndFileMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("keeps an in-flight unbound query intact across onReconnect after getFoundLocationsQuery while invalidating unbound proofs on real rebind", async () => {
    expect(
      await AvaQueryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
      ),
    ).toEqual([]);
    await _assertUnboundProofSurvivesThenInvalidatesOnRebind(() => {
      LocationReadScope.onReconnect();
    });
  });

  it("keeps an in-flight unbound query intact across consecutive onReconnect and mirrorRefreshed transitions while invalidating on real rebind", async () => {
    await _assertUnboundProofSurvivesThenInvalidatesOnRebind(() => {
      LocationReadScope.onReconnect();
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
        mirrorRefreshed: true,
      });
    });
  });
});
