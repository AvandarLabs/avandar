/**
 * Integration tests verifying mid-flight ticket rechecks (after acquire,
 * before committing load, before final SQL, and before returning its result),
 * dropping/cancelling obsolete work under the existing lease, and ensuring a
 * stale view never satisfies a later ordinary query.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACQUIRED_PARQUET_BLOB,
  acquireMock,
  createLocatedWorkspaceMediator,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  resetLocatedCoverageTestState,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
  makeLocatedColumnForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { User } from "$/models/User/User";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { RawQueryOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const SELECT_LATITUDE_SQL = `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`;
const ORDINARY_QUERY_SQL = `SELECT "street" FROM "${LOCATED_DATASET_ID}"`;

let relationCache: InMemoryRelationCache;
let inMemoryTables: Set<string>;

function _createDeferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function _mockAcquirableCsvSource(): void {
  datasetGetAllMock.mockResolvedValue([
    {
      id: LOCATED_DATASET_ID,
      name: "located-csv",
      sourceType: "csv_file",
      workspaceId: LOCATED_WORKSPACE_ID,
    },
  ]);
  csvSourceGetAllMock.mockResolvedValue([{ datasetId: LOCATED_DATASET_ID }]);
}

async function _seedStorageBytes(): Promise<void> {
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: ACQUIRED_PARQUET_BLOB,
    staleAt: undefined,
  });
}

async function _createMediatorForCurrentUser(
  options: Readonly<{ userId?: User.Id; cache?: InMemoryRelationCache }> = {},
) {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  const userId = options.userId ?? LocationReadScope.getAuthenticatedUserId()!;
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch: LocationReadScope.getWorkspaceEpoch(
          LOCATED_WORKSPACE_ID,
        ),
      },
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
      relationCache: options.cache ?? relationCache,
      principalKey: `w:${LOCATED_WORKSPACE_ID}:${userId}`,
    },
  });
}

async function _assertUserBOrdinaryQueryReloadsFresh(
  options: Readonly<{ keepStaleViewResident?: boolean }> = {},
): Promise<void> {
  if (options.keepStaleViewResident) {
    inMemoryTables.add(LOCATED_DATASET_ID);
  }
  locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue([
    makeLocatedColumnForTest({ originalName: "street", name: "street" }),
  ]);
  await relationCache.write({
    identity: {
      principal: `w:${LOCATED_WORKSPACE_ID}:${USER_B}`,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: ACQUIRED_PARQUET_BLOB,
    staleAt: undefined,
  });
  const loadsBeforeUserB = loadParquetMock.mock.calls.length;
  const userBMediator = await _createMediatorForCurrentUser({ userId: USER_B });
  runRawQueryMock.mockResolvedValueOnce({ data: [{ street: "User B row" }] });

  const userBResult = await userBMediator.runQuery({
    rawSql: ORDINARY_QUERY_SQL,
  });

  expect(userBResult).toEqual({ data: [{ street: "User B row" }] });
  expect(loadParquetMock).toHaveBeenCalledTimes(loadsBeforeUserB + 1);
  const userBLoad = loadParquetMock.mock.calls[loadsBeforeUserB]?.[0] as Record<
    string,
    unknown
  >;
  expect(Object.keys(userBLoad)).not.toContain("locationJoin");
}

beforeEach(() => {
  inMemoryTables = new Set<string>();
  relationCache = resetLocatedCoverageTestState();
  getTableOrViewNamesMock.mockImplementation(async () => {
    return Array.from(inMemoryTables);
  });
  loadParquetMock.mockImplementation(async (options: { tableName: string }) => {
    inMemoryTables.add(options.tableName);
    return { locationLoadStatus: "joined" };
  });
  dropTableViewAndFileMock.mockImplementation(
    async (options: { tableOrViewName: string }) => {
      inMemoryTables.delete(options.tableOrViewName);
    },
  );
  _mockAcquirableCsvSource();
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator late account changes and mid-flight ticket rechecks", () => {
  it("aborts after acquire without caching bytes or loading DuckDB when account changes mid-acquire", async () => {
    const acquireStarted = _createDeferred();
    const finishAcquire = _createDeferred<{
      ref: { kind: "dataset"; id: typeof LOCATED_DATASET_ID };
      parquetBlob: Blob;
      sourceVersion: undefined;
      maxAgeMs: undefined;
    }>();
    acquireMock.mockImplementationOnce(() => {
      acquireStarted.resolve();
      return finishAcquire.promise;
    });
    const writeSpy = vi.spyOn(relationCache, "write");
    const mediatorA = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const queryA = mediatorA.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    await acquireStarted.promise;
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    finishAcquire.resolve({
      ref: { kind: "dataset", id: LOCATED_DATASET_ID },
      parquetBlob: ACQUIRED_PARQUET_BLOB,
      sourceVersion: undefined,
      maxAgeMs: undefined,
    });

    await expect(queryA).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(writeSpy).not.toHaveBeenCalled();
    expect(loadParquetMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).not.toHaveBeenCalled();
  });

  it("drops an obsolete view under the existing lease when account changes while building and blocks later ordinary reuse", async () => {
    await _seedStorageBytes();
    const loadStarted = _createDeferred();
    const finishLoad = _createDeferred<{ locationLoadStatus: "joined" }>();
    let observedLease: DatasetDuckDbLease | undefined;
    loadParquetMock.mockImplementationOnce(
      (options: {
        datasetDuckDbLease: DatasetDuckDbLease;
        tableName: string;
      }) => {
        observedLease = options.datasetDuckDbLease;
        inMemoryTables.add(options.tableName);
        loadStarted.resolve();
        return finishLoad.promise;
      },
    );
    const rememberSpy = vi.spyOn(QueryableRelationColumns, "remember");
    const mediatorA = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const queryA = mediatorA.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    await loadStarted.promise;
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    finishLoad.resolve({ locationLoadStatus: "joined" });

    await expect(queryA).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(rememberSpy).not.toHaveBeenCalled();
    expect(runRawQueryMock).not.toHaveBeenCalled();
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
      tableOrViewName: LOCATED_DATASET_ID,
      datasetDuckDbLease: observedLease,
    });
    expect(LocationReadScope.getTrackedJoinedDatasetIds()).not.toContain(
      LOCATED_DATASET_ID,
    );
    expect(inMemoryTables.has(LOCATED_DATASET_ID)).toBe(false);

    await _assertUserBOrdinaryQueryReloadsFresh({
      keepStaleViewResident: true,
    });
  });

  it("cancels running final SQL, drops the obsolete view under the existing lease, and blocks later ordinary reuse", async () => {
    await _seedStorageBytes();
    const sqlStarted = _createDeferred();
    const fallbackRelease = _createDeferred<{ data: unknown[] }>();
    let observedSignal: AbortSignal | undefined;
    let observedLease: DatasetDuckDbLease | undefined;
    runRawQueryMock.mockImplementationOnce(
      (_sql: string, options: RawQueryOptions) => {
        observedSignal = options.signal;
        observedLease = options.datasetDuckDbLease;
        sqlStarted.resolve();
        return new Promise((resolve, reject) => {
          void fallbackRelease.promise.then(resolve, reject);
          options.signal?.addEventListener(
            "abort",
            () => {
              reject(options.signal?.reason ?? new Error("aborted"));
            },
            { once: true },
          );
        });
      },
    );
    const mediatorA = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const queryA = mediatorA.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    try {
      await sqlStarted.promise;
      expect(observedSignal).toBeDefined();
      expect(observedSignal?.aborted).toBe(false);

      LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
      expect(observedSignal?.aborted).toBe(true);

      await expect(queryA).rejects.toBeInstanceOf(LocationReadScopeError);
      expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
        tableOrViewName: LOCATED_DATASET_ID,
        datasetDuckDbLease: observedLease,
      });

      await _assertUserBOrdinaryQueryReloadsFresh();
    } finally {
      fallbackRelease.resolve({ data: [] });
      await queryA.catch(() => {});
    }
  });

  it("discards a resolved final SQL result and drops the obsolete view when account changes before returning", async () => {
    await _seedStorageBytes();
    const sqlStarted = _createDeferred();
    const finishSql = _createDeferred<{ data: Array<{ latitude: number }> }>();
    let observedLease: DatasetDuckDbLease | undefined;
    runRawQueryMock.mockImplementationOnce(
      (_sql: string, options: RawQueryOptions) => {
        observedLease = options.datasetDuckDbLease;
        sqlStarted.resolve();
        return finishSql.promise;
      },
    );
    const mediatorA = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const queryA = mediatorA.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    await sqlStarted.promise;
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    finishSql.resolve({ data: [{ latitude: 51.5237 }] });

    await expect(queryA).rejects.toBeInstanceOf(LocationReadScopeError);
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
      tableOrViewName: LOCATED_DATASET_ID,
      datasetDuckDbLease: observedLease,
    });

    await _assertUserBOrdinaryQueryReloadsFresh();
  });

  it("blocks a later ordinary query even when dropping the stale view fails after a late account change", async () => {
    await _seedStorageBytes();
    const sqlStarted = _createDeferred();
    const finishSql = _createDeferred<{ data: Array<{ latitude: number }> }>();
    dropTableViewAndFileMock.mockRejectedValue(new Error("drop failed"));
    runRawQueryMock.mockImplementationOnce(() => {
      sqlStarted.resolve();
      return finishSql.promise;
    });
    const mediatorA = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const queryA = mediatorA.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    await sqlStarted.promise;
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
    finishSql.resolve({ data: [{ latitude: 51.5237 }] });

    await expect(queryA).rejects.toBeInstanceOf(LocationReadScopeError);
    await LocationReadScope.flushPendingCleanups();
    expect(QueryableRelationColumns.isReloadRequired(LOCATED_DATASET_ID)).toBe(
      true,
    );

    await _assertUserBOrdinaryQueryReloadsFresh({
      keepStaleViewResident: true,
    });
  });
});
