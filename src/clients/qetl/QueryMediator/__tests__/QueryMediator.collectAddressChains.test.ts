/**
 * Integration tests exercising `QueryMediatorFactory`'s `collectAddressChains`
 * method end-to-end through the bound `queryRunner`, `CatalogReads`,
 * `LocationReadScope`, and `DatasetDuckDbCoordinator`.
 */

import { prop, MIMEType } from "@avandar/utils";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { makePrincipalKeyFromPublicSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  createDeferred,
  createStubDuckDbConnection,
  makeCollectorColumnsForTest,
  makeCollectorDatasetForTest,
  makeCollisionColumnsForTest,
  makeFiveKeyDistinctAddresses,
  makeFiveKeyFoundLocations,
  makeWorkspaceRunnerOptionsForTest,
  OTHER_USER_ID,
  resetCollectorTestState,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type * as duckdb from "@duckdb/duckdb-wasm";

const SEEDED_BLOB = new Blob(["seeded-parquet"], {
  type: MIMEType.APPLICATION_PARQUET,
});

const PUBLIC_PRINCIPAL_KEY = makePrincipalKeyFromPublicSession({
  bucket: "published",
  dashboardId: "dddddddd-4444-4444-8444-dddddddddddd",
  snapshotRevision: "2026-12-20T10:00:00.000Z",
});

const {
  datasetColumnGetAllMock,
  datasetGetAllMock,
  datasetGetByIdMock,
  dropTableViewAndFileMock,
  foundGetAllMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  readDistinctAddressesMock,
  runRawQueryMock,
  settingsGetByDatasetIdMock,
  withConnectionMock,
} = vi.hoisted(() => {
  return {
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    datasetGetByIdMock: vi.fn(),
    dropTableViewAndFileMock: vi.fn(),
    foundGetAllMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    loadParquetMock: vi.fn(),
    readDistinctAddressesMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    settingsGetByDatasetIdMock: vi.fn(),
    withConnectionMock: vi.fn(),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      getTableOrViewNames: getTableOrViewNamesMock,
      loadParquet: loadParquetMock,
      projectParquetBlob: vi.fn(
        async ({ parquetBlob }: { parquetBlob: Blob }) => {
          return parquetBlob;
        },
      ),
      readDistinctAddresses: readDistinctAddressesMock,
      runRawQuery: runRawQueryMock,
      withConnection: withConnectionMock,
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DatasetClient: buildCachedClientMock({
      clientName: "DatasetClient",
      methods: { getAll: datasetGetAllMock, getById: datasetGetByIdMock },
    }),
  };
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
        methods: { getByDatasetId: settingsGetByDatasetIdMock },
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
        methods: { getAllByDatasetId: foundGetAllMock },
      }),
    };
  },
);

vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions")
      >()),
      getVirtualRelationDefinitions: async () => {
        return {};
      },
    };
  },
);

function _describeRows(names: readonly string[]) {
  return {
    data: names.map((columnName) => {
      return { column_name: columnName };
    }),
  };
}

function _mockCollisionCatalog(): void {
  datasetColumnGetAllMock.mockResolvedValue(makeCollisionColumnsForTest());
  settingsGetByDatasetIdMock.mockResolvedValue(undefined);
  runRawQueryMock.mockImplementation(async (sql: string) => {
    return sql.startsWith("DESCRIBE")
      ? _describeRows(["col_a", "col_b", "notes"])
      : { data: [] };
  });
}

let QueryMediatorFactory: typeof QueryMediatorFactoryType;
let relationCache: InMemoryRelationCache;

function _createMediator(overrides: Readonly<Partial<QetlRunnerOptions>> = {}) {
  return QueryMediatorFactory.create("QueryMediator", {
    state: makeWorkspaceRunnerOptionsForTest({ relationCache, overrides }),
  });
}

beforeAll(async () => {
  ({ QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator"));
});

beforeEach(async () => {
  resetCollectorTestState();
  QueryableRelationColumns.clear();
  LocationReadScope.setDependenciesForTest({
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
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
    payload: SEEDED_BLOB,
    staleAt: undefined,
  });
  datasetGetByIdMock.mockResolvedValue(makeCollectorDatasetForTest());
  datasetGetAllMock.mockResolvedValue([makeCollectorDatasetForTest()]);
  datasetColumnGetAllMock.mockResolvedValue(makeCollectorColumnsForTest());
  settingsGetByDatasetIdMock.mockResolvedValue(makeLocationSettingsForTest());
  foundGetAllMock.mockResolvedValue(makeFiveKeyFoundLocations());
  getTableOrViewNamesMock.mockResolvedValue([]);
  loadParquetMock.mockResolvedValue({ locationLoadStatus: "joined" });
  withConnectionMock.mockImplementation(
    async (cb: (conn: duckdb.AsyncDuckDBConnection) => Promise<unknown>) => {
      return await cb(createStubDuckDbConnection());
    },
  );
  runRawQueryMock.mockImplementation(async (sql: string) => {
    return sql.startsWith("DESCRIBE")
      ? _describeRows(["street", "city", "notes"])
      : { data: [] };
  });
  readDistinctAddressesMock.mockResolvedValue(makeFiveKeyDistinctAddresses());
});

afterEach(() => {
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator.collectAddressChains", () => {
  it("loads through runQuery under one lease, reuses the verified snapshot, and returns exact totals", async () => {
    const mediator = _createMediator();
    const result = await mediator.collectAddressChains({
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
      onlyMissing: true,
      limit: 1,
    });

    expect(result).toMatchObject({
      rowCount: 11,
      distinctAddressCount: 5,
      missingAddressCount: 2,
      rowCountByAddressKey: { d: 1 },
    });
    expect(result.chains.map(prop("addressKey"))).toEqual(["d"]);
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
    expect(settingsGetByDatasetIdMock).toHaveBeenCalledTimes(1);
    expect(foundGetAllMock).toHaveBeenCalledTimes(1);
    const loadLease = loadParquetMock.mock.calls[0]?.[0]?.datasetDuckDbLease;
    expect(
      readDistinctAddressesMock.mock.calls[0]?.[0]?.datasetDuckDbLease,
    ).toBe(loadLease);
    expect(runRawQueryMock).toHaveBeenCalledWith(
      `SELECT 1 FROM "${LOCATED_DATASET_ID}" LIMIT 0`,
      expect.objectContaining({ datasetDuckDbLease: loadLease }),
    );
  });

  it("rejects unread attempts degraded during runQuery even when onlyMissing is false, then recovers", async () => {
    foundGetAllMock.mockRejectedValueOnce(new Error("found degraded"));
    foundGetAllMock.mockRejectedValueOnce(new Error("found still down"));
    const mediator = _createMediator();
    const request = {
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
      onlyMissing: false,
    };

    await expect(mediator.collectAddressChains(request)).rejects.toThrow(
      /found locations/i,
    );
    const recovered = await mediator.collectAddressChains(request);
    expect(recovered.missingAddressCount).toBe(2);
  });

  it("rejects public, stored, unverified, and denied mediators without touching storage, leases, or found reads", async () => {
    const publicMediator = _createMediator({
      duckDbReadMode: "public",
      datasetColumnSource: "stored",
      workspaceAuthorization: undefined,
      assertQueryDependencies: undefined,
      principalKey: PUBLIC_PRINCIPAL_KEY,
    });
    const deniedLeaseIdsMock = vi.fn(async () => {
      return [LOCATED_DATASET_ID];
    });
    const deniedMediator = _createMediator({
      assertQueryDependencies: async () => {
        throw new WorkspaceRelationsDeniedError({
          workspaceId: LOCATED_WORKSPACE_ID,
          deniedDatasetIds: [LOCATED_DATASET_ID],
        });
      },
      getDuckDbLeaseDatasetIds: deniedLeaseIdsMock,
    });
    const coordSpy = vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    );
    const cacheReadSpy = vi.spyOn(relationCache, "readPayload");
    const request = {
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
      onlyMissing: true,
    };

    await expect(
      publicMediator.collectAddressChains(request),
    ).rejects.toThrow();
    await expect(
      deniedMediator.collectAddressChains(request),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    await expect(
      deniedMediator.collectAddressChains(request),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(deniedLeaseIdsMock).not.toHaveBeenCalled();
    expect(coordSpy).not.toHaveBeenCalled();
    expect(cacheReadSpy).not.toHaveBeenCalled();
    expect(foundGetAllMock).not.toHaveBeenCalled();
    expect(loadParquetMock).not.toHaveBeenCalled();
  });

  it("requests all columns on alias collision, blocks concurrent replacement, and retires views on account switch", async () => {
    _mockCollisionCatalog();
    const readStarted = createDeferred();
    const finishRead =
      createDeferred<ReturnType<typeof makeFiveKeyDistinctAddresses>>();
    readDistinctAddressesMock.mockImplementationOnce(() => {
      readStarted.resolve();
      return finishRead.promise;
    });
    const cacheReadSpy = vi.spyOn(relationCache, "readPayload");
    const mediator = _createMediator();

    const pending = mediator.collectAddressChains({
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames: ["col_b"],
      countryName: "United Kingdom",
      onlyMissing: false,
    });
    await readStarted.promise;
    expect(cacheReadSpy.mock.calls[0]?.[0]?.columns).toBe("all");

    let replacementStarted = false;
    const replacement =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [LOCATED_DATASET_ID],
        operation: async () => {
          replacementStarted = true;
        },
      });
    await Promise.resolve();
    expect(replacementStarted).toBe(false);

    LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    finishRead.resolve(makeFiveKeyDistinctAddresses());

    await expect(pending).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: LOCATED_DATASET_ID }),
    );
    await replacement;
    expect(replacementStarted).toBe(true);
  });
});
