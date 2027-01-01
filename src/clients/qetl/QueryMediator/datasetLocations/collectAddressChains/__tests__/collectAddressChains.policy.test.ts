/**
 * Unit tests for `collectAddressChains` workspace policy enforcement,
 * sequential dependency authorization, populated-cache repeated denials, and
 * foreign-workspace or signed-out rejections.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makePrincipalKeyFromPublicSession } from "$/models/relations/RelationCacheKey/RelationCacheKey";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getNullableDatasetByIdQueryKey } from "@/clients/qetl/QueryMediator/CatalogReads/readNullableDatasetById";
import {
  createDeferred,
  createStubDuckDbConnection,
  createStubRunQueryForTest,
  makeCollectorDatasetForTest,
  makeFiveKeyDistinctAddresses,
  makeWorkspaceRunnerOptionsForTest,
  OTHER_DATASET_ID,
  OTHER_USER_ID,
  OTHER_WORKSPACE_ID,
  resetCollectorTestState,
  setupCollectorCatalogMocks,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PublicSnapshotDuckDbOwner } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { CollectorCatalogMocks } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import type { QetlRunnerOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type * as duckdb from "@duckdb/duckdb-wasm";

const PUBLIC_OWNER: PublicSnapshotDuckDbOwner = {
  bucket: "published",
  dashboardId: "dddddddd-4444-4444-8444-dddddddddddd" as Dashboard.Id,
  snapshotRevision: "2026-12-20T10:00:00.000Z",
};

const PUBLIC_PRINCIPAL_KEY = makePrincipalKeyFromPublicSession({
  bucket: "published",
  dashboardId: "dddddddd-4444-4444-8444-dddddddddddd",
  snapshotRevision: "2026-12-20T10:00:00.000Z",
});

const {
  datasetGetByIdMock,
  dropTableViewAndFileMock,
  readDistinctAddressesMock,
  runRawQueryMock,
  withConnectionMock,
} = vi.hoisted(() => {
  return {
    datasetGetByIdMock: vi.fn(),
    dropTableViewAndFileMock: vi.fn(),
    readDistinctAddressesMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    withConnectionMock: vi.fn(),
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DatasetClient: buildCachedClientMock({
      clientName: "DatasetClient",
      methods: { getById: datasetGetByIdMock },
    }),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      readDistinctAddresses: readDistinctAddressesMock,
      runRawQuery: runRawQueryMock,
      withConnection: withConnectionMock,
    },
  };
});

let getColumnsMock: CollectorCatalogMocks["getColumnsMock"];
let getBindingMock: CollectorCatalogMocks["getBindingMock"];
let getFoundMock: CollectorCatalogMocks["getFoundMock"];

function _assertZeroSqlAndStorage(runQuerySpy: ReturnType<typeof vi.fn>): void {
  expect(runQuerySpy).not.toHaveBeenCalled();
  expect(withConnectionMock).not.toHaveBeenCalled();
  expect(runRawQueryMock).not.toHaveBeenCalled();
  expect(readDistinctAddressesMock).not.toHaveBeenCalled();
}

beforeEach(() => {
  resetCollectorTestState();
  LocationReadScope.setDependenciesForTest({
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
  });
  ({ getColumnsMock, getBindingMock, getFoundMock } =
    setupCollectorCatalogMocks());
  datasetGetByIdMock.mockResolvedValue(makeCollectorDatasetForTest());
  withConnectionMock.mockImplementation(
    async (cb: (conn: duckdb.AsyncDuckDBConnection) => Promise<unknown>) => {
      return await cb(createStubDuckDbConnection());
    },
  );
  runRawQueryMock.mockResolvedValue({
    data: [
      { column_name: "street" },
      { column_name: "city" },
      { column_name: "notes" },
    ],
  });
  readDistinctAddressesMock.mockResolvedValue(makeFiveKeyDistinctAddresses());
});

afterEach(() => {
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("collectAddressChains policy and authorization guards", () => {
  it("rejects public, stored, unverified, and foreign mediators with zero catalog or SQL work", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const cases: ReadonlyArray<Readonly<Partial<QetlRunnerOptions>>> = [
      { duckDbReadMode: "public" },
      { publicSnapshotDuckDbOwner: PUBLIC_OWNER },
      { datasetColumnSource: "stored" },
      { workspaceAuthorization: undefined },
      { assertQueryDependencies: undefined },
      { principalKey: PUBLIC_PRINCIPAL_KEY },
      {
        workspaceAuthorization: {
          userId: OTHER_USER_ID,
          workspaceId: LOCATED_WORKSPACE_ID,
          sessionGeneration: LocationReadScope.getSessionGeneration(),
          workspaceEpoch:
            LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
        },
      },
    ];

    await Promise.all(
      cases.map(async (overrides) => {
        const runnerOptions = makeWorkspaceRunnerOptionsForTest({ overrides });
        await expect(
          collectAddressChains({
            runnerOptions,
            runQuery,
            collectOptions: {
              datasetId: LOCATED_DATASET_ID,
              addressColumnOriginalNames: ["street", "city"],
              countryName: "United Kingdom",
              onlyMissing: true,
            },
          }),
        ).rejects.toThrow();
      }),
    );

    expect(datasetGetByIdMock).not.toHaveBeenCalled();
    expect(getColumnsMock).not.toHaveBeenCalled();
    expect(getBindingMock).not.toHaveBeenCalled();
    expect(getFoundMock).not.toHaveBeenCalled();
    _assertZeroSqlAndStorage(runQuerySpy);
  });

  it("blocks denied relations repeatedly from a populated cache with zero catalog, lease, or found calls", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const validRunner = makeWorkspaceRunnerOptionsForTest();
    await collectAddressChains({
      runnerOptions: validRunner,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    vi.clearAllMocks();

    const deniedRunner = makeWorkspaceRunnerOptionsForTest({
      relationCache: validRunner.relationCache,
      overrides: {
        assertQueryDependencies: vi.fn(async () => {
          throw new WorkspaceRelationsDeniedError({
            workspaceId: LOCATED_WORKSPACE_ID,
            deniedDatasetIds: [LOCATED_DATASET_ID],
          });
        }),
      },
    });
    const coordSpy = vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    );
    const cacheReadSpy = vi.spyOn(deniedRunner.relationCache, "readPayload");

    const deniedCall = {
      runnerOptions: deniedRunner,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: false,
      },
    };
    await expect(collectAddressChains(deniedCall)).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );
    await expect(collectAddressChains(deniedCall)).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );

    expect(datasetGetByIdMock).not.toHaveBeenCalled();
    expect(getColumnsMock).not.toHaveBeenCalled();
    expect(getBindingMock).not.toHaveBeenCalled();
    expect(getFoundMock).not.toHaveBeenCalled();
    expect(deniedRunner.getDuckDbLeaseDatasetIds).not.toHaveBeenCalled();
    expect(coordSpy).not.toHaveBeenCalled();
    expect(cacheReadSpy).not.toHaveBeenCalled();
    _assertZeroSqlAndStorage(runQuerySpy);
  });

  it("waits for dependency authorization before calling any catalog or found read", async () => {
    const authDeferred = createDeferred<Dataset.Id[]>();
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest({
      overrides: {
        assertQueryDependencies: vi.fn(() => {
          return authDeferred.promise;
        }),
      },
    });

    const pending = collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    await Promise.resolve();
    await Promise.resolve();

    expect(datasetGetByIdMock).not.toHaveBeenCalled();
    expect(getColumnsMock).not.toHaveBeenCalled();
    expect(getBindingMock).not.toHaveBeenCalled();
    expect(getFoundMock).not.toHaveBeenCalled();

    authDeferred.reject(
      new WorkspaceRelationsDeniedError({
        workspaceId: LOCATED_WORKSPACE_ID,
        deniedDatasetIds: [LOCATED_DATASET_ID],
      }),
    );
    await expect(pending).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(getFoundMock).not.toHaveBeenCalled();
  });

  it("rejects datasets owned by a foreign workspace or unauthenticated scopes", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    datasetGetByIdMock.mockResolvedValueOnce(
      makeCollectorDatasetForTest({ workspaceId: OTHER_WORKSPACE_ID }),
    );
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();

    await expect(
      collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: {
          datasetId: LOCATED_DATASET_ID,
          addressColumnOriginalNames: ["street", "city"],
          countryName: "United Kingdom",
          onlyMissing: true,
        },
      }),
    ).rejects.toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(getFoundMock).not.toHaveBeenCalled();
    _assertZeroSqlAndStorage(runQuerySpy);

    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    await expect(
      collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: {
          datasetId: OTHER_DATASET_ID,
          addressColumnOriginalNames: ["street"],
          countryName: "United Kingdom",
          onlyMissing: true,
        },
      }),
    ).rejects.toBeInstanceOf(LocationReadScopeError);
  });

  it("rejects warm-invalidated DatasetClient.getById when another workspace revokes mid-flight", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const datasetKey = getNullableDatasetByIdQueryKey(LOCATED_DATASET_ID);
    AvaQueryClient.setQueryData(datasetKey, makeCollectorDatasetForTest());
    await AvaQueryClient.invalidateQueries({
      queryKey: ["DatasetClient"],
      refetchType: "none",
    });
    const getByIdStarted = createDeferred();
    const getByIdResult = createDeferred<Dataset.T>();
    datasetGetByIdMock.mockImplementationOnce(() => {
      getByIdStarted.resolve();
      return getByIdResult.promise;
    });

    const collectPromise = collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    await getByIdStarted.promise;

    LocationReadScope.revokeWorkspace(OTHER_WORKSPACE_ID);

    await expect(collectPromise).rejects.toMatchObject({
      name: "LocationReadScopeError",
      code: "workspace-epoch-mismatch",
    });
    expect(getColumnsMock).not.toHaveBeenCalled();
    expect(getBindingMock).not.toHaveBeenCalled();
    expect(getFoundMock).not.toHaveBeenCalled();
    _assertZeroSqlAndStorage(runQuerySpy);
    getByIdResult.resolve(makeCollectorDatasetForTest());
  });
});
