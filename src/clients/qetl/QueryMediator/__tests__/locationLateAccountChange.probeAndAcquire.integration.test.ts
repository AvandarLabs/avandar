/**
 * Integration tests verifying post-probe scope guards and mid-acquire rejection
 * handling retire warm obsolete views under the held lease and prevent
 * unauthorized post-revocation acquisition or callbacks.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  ACQUIRED_PARQUET_BLOB,
  acquireMock,
  createLocatedWorkspaceMediator,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
  EXTRA_LEASE_DATASET_ID,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  makeLocatedColumnsWithNotes,
  resetLocatedCoverageTestState,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { User } from "$/models/User/User";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const DATASET_1 = LOCATED_DATASET_ID;
const DATASET_2 = EXTRA_LEASE_DATASET_ID;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;

const D2_STREET_ID = "33333333-3333-4333-8333-333333333601" as DatasetColumn.Id;
const D2_CITY_ID = "33333333-3333-4333-8333-333333333602" as DatasetColumn.Id;
const D2_LAT_ID = "33333333-3333-4333-8333-333333333603" as DatasetColumn.Id;
const D2_LON_ID = "33333333-3333-4333-8333-333333333604" as DatasetColumn.Id;
const D2_MATCH_ID = "33333333-3333-4333-8333-333333333605" as DatasetColumn.Id;
const D2_SETTINGS_ID =
  "44444444-4444-4444-8444-444444444602" as DatasetGeocodingBinding.Id;
const D2_FOUND_ID =
  "55555555-5555-4555-8555-555555555609" as GeocodedAddress.Id;

const SELECT_D1_LAT_SQL = `SELECT "latitude" FROM "${DATASET_1}"`;
const SELECT_D1_WIDER_SQL = `SELECT "latitude", "notes" FROM "${DATASET_1}"`;
const MULTI_JOIN_SQL = [
  `SELECT a."latitude", b."latitude" AS lat2`,
  `FROM "${DATASET_1}" a JOIN "${DATASET_2}" b ON a."city" = b."city"`,
].join(" ");

let relationCache: InMemoryRelationCache;
let locationQueryClient: QueryClient;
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

function _makeDataset2Columns(): DatasetColumn.T[] {
  return makeLocatedColumnsForTest({
    datasetId: DATASET_2,
    street: { id: D2_STREET_ID },
    city: { id: D2_CITY_ID },
    latitude: { id: D2_LAT_ID },
    longitude: { id: D2_LON_ID },
    match: { id: D2_MATCH_ID },
  });
}

function _makeDataset2Settings(): DatasetGeocodingBinding.T {
  return makeLocationSettingsForTest({
    id: D2_SETTINGS_ID,
    datasetId: DATASET_2,
    addressColumnIds: [D2_STREET_ID, D2_CITY_ID],
    latitudeColumnId: D2_LAT_ID,
    longitudeColumnId: D2_LON_ID,
    matchColumnId: D2_MATCH_ID,
  });
}

async function _seedStorageDataset(
  options: Readonly<{
    datasetId: Dataset.Id;
    columns?: readonly string[] | "all";
  }>,
): Promise<void> {
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: options.datasetId },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: options.columns ?? ["city", "street"],
    payload: ACQUIRED_PARQUET_BLOB,
    staleAt: undefined,
  });
}

function _captureNextQueryLease(): Readonly<{
  getLease: () => DatasetDuckDbLease | undefined;
}> {
  const originalRun =
    DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation;
  let capturedLease: DatasetDuckDbLease | undefined;
  vi.spyOn(
    DatasetDuckDbCoordinator,
    "runCoordinatedDatasetDuckDbOperation",
  ).mockImplementationOnce((options) => {
    return originalRun({
      ...options,
      operation: (lease) => {
        capturedLease = lease;
        return options.operation(lease);
      },
    });
  });
  return {
    getLease: () => {
      return capturedLease;
    },
  };
}

function _getDroppedTablesUnderLease(
  lease: DatasetDuckDbLease | undefined,
): string[] {
  return dropTableViewAndFileMock.mock.calls.flatMap((call) => {
    const callOptions = call[0] as
      | { tableOrViewName?: string; datasetDuckDbLease?: DatasetDuckDbLease }
      | undefined;
    return lease !== undefined &&
      callOptions?.datasetDuckDbLease === lease &&
      callOptions.tableOrViewName !== undefined
      ? [callOptions.tableOrViewName]
      : [];
  });
}

function _clearActivityMocks(): void {
  datasetGetAllMock.mockClear();
  acquireMock.mockClear();
  loadParquetMock.mockClear();
  dropTableViewAndFileMock.mockClear();
  runRawQueryMock.mockClear();
}

beforeEach(() => {
  inMemoryTables = new Set<string>();
  relationCache = resetLocatedCoverageTestState();
  locationQueryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 6 * 60 * 1000, retry: false } },
  });
  LocationReadScope.setDependenciesForTest({
    queryClient: locationQueryClient,
    duckDbClient: { dropTableViewAndFile: dropTableViewAndFileMock },
  });
  CatalogReads.setDependenciesForTest({
    queryClient: locationQueryClient,
    isOnline: () => {
      return true;
    },
  });
  getTableOrViewNamesMock.mockImplementation(async () => {
    return Array.from(inMemoryTables);
  });
  loadParquetMock.mockImplementation(async (options: { tableName: string }) => {
    inMemoryTables.add(options.tableName);
    DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(
      options.tableName,
    );
    return { locationLoadStatus: "joined" };
  });
  dropTableViewAndFileMock.mockImplementation(
    async (options: { tableOrViewName: string }) => {
      inMemoryTables.delete(options.tableOrViewName);
    },
  );
  datasetColumnGetAllMock.mockResolvedValue([
    ...makeLocatedColumnsWithNotes(DATASET_1),
    ..._makeDataset2Columns(),
  ]);
  locationSettingsGetByDatasetIdMock.mockImplementation(
    async (params: Readonly<{ datasetId: Dataset.Id }>) => {
      return params.datasetId === DATASET_2
        ? _makeDataset2Settings()
        : makeLocationSettingsForTest();
    },
  );
  foundLocationsGetAllByDatasetIdMock.mockImplementation(
    async (params: Readonly<{ datasetId: Dataset.Id }>) => {
      return params.datasetId === DATASET_2
        ? [makeFoundLocationForTest({ id: D2_FOUND_ID, datasetId: DATASET_2 })]
        : [makeFoundLocationForTest()];
    },
  );
  datasetGetAllMock.mockResolvedValue(
    [DATASET_1, DATASET_2].map((id) => {
      return {
        id,
        name: `located-${id}`,
        sourceType: "csv_file",
        workspaceId: LOCATED_WORKSPACE_ID,
      };
    }),
  );
  csvSourceGetAllMock.mockResolvedValue([
    { datasetId: DATASET_1 },
    { datasetId: DATASET_2 },
  ]);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  locationQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator post-probe and mid-acquire scope revocations", () => {
  it("retires warm views and skips acquire when account changes while probing DuckDB", async () => {
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [DATASET_1];
      },
    });
    await mediator.runQuery({ rawSql: SELECT_D1_LAT_SQL });
    _clearActivityMocks();

    const probeSpy = vi.spyOn(relationCache, "probe");
    const onRelationFetched = vi.fn();
    const probeStarted = _createDeferred();
    const finishProbe = _createDeferred<string[]>();
    const leaseCapture = _captureNextQueryLease();
    getTableOrViewNamesMock.mockImplementationOnce(() => {
      probeStarted.resolve();
      return finishProbe.promise;
    });

    const queryPromise = mediator.runQuery({
      rawSql: SELECT_D1_LAT_SQL,
      onRelationFetched,
    });
    try {
      await probeStarted.promise;
      LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
      finishProbe.resolve(Array.from(inMemoryTables));

      await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
      expect(_getDroppedTablesUnderLease(leaseCapture.getLease())).toEqual([
        DATASET_1,
      ]);
      expect(inMemoryTables.has(DATASET_1)).toBe(false);
      expect(probeSpy).not.toHaveBeenCalled();
      expect(datasetGetAllMock).not.toHaveBeenCalled();
      expect(acquireMock).not.toHaveBeenCalled();
      expect(loadParquetMock).not.toHaveBeenCalled();
      expect(onRelationFetched).not.toHaveBeenCalled();
      expect(runRawQueryMock).not.toHaveBeenCalled();
    } finally {
      finishProbe.resolve([]);
      await queryPromise.catch(() => {});
    }
  });

  it("retires only the revoked dataset and suppresses callbacks when a dataset is revoked during probe", async () => {
    await _seedStorageDataset({ datasetId: DATASET_1, columns: "all" });
    await _seedStorageDataset({ datasetId: DATASET_2, columns: "all" });
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [DATASET_1, DATASET_2];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [DATASET_1, DATASET_2];
      },
    });
    await mediator.runQuery({ rawSql: MULTI_JOIN_SQL });
    _clearActivityMocks();

    const probeSpy = vi.spyOn(relationCache, "probe");
    const onRelationFetched = vi.fn();
    const probeStarted = _createDeferred();
    const finishProbe = _createDeferred<string[]>();
    const leaseCapture = _captureNextQueryLease();
    getTableOrViewNamesMock.mockImplementationOnce(() => {
      probeStarted.resolve();
      return finishProbe.promise;
    });

    const queryPromise = mediator.runQuery({
      rawSql: MULTI_JOIN_SQL,
      onRelationFetched,
    });
    try {
      await probeStarted.promise;
      LocationReadScope.revoke(DATASET_1);
      finishProbe.resolve(Array.from(inMemoryTables));

      await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
      expect(_getDroppedTablesUnderLease(leaseCapture.getLease())).toEqual([
        DATASET_1,
      ]);
      expect(inMemoryTables.has(DATASET_1)).toBe(false);
      expect(inMemoryTables.has(DATASET_2)).toBe(true);
      expect(probeSpy).not.toHaveBeenCalled();
      expect(datasetGetAllMock).not.toHaveBeenCalled();
      expect(acquireMock).not.toHaveBeenCalled();
      expect(loadParquetMock).not.toHaveBeenCalled();
      expect(onRelationFetched).not.toHaveBeenCalled();
      expect(runRawQueryMock).not.toHaveBeenCalled();
    } finally {
      finishProbe.resolve([]);
      await queryPromise.catch(() => {});
    }
  });

  it("retires warm views under the lease and throws LocationReadScopeError when acquire rejects after account change", async () => {
    await _seedStorageDataset({ datasetId: DATASET_1 });
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [DATASET_1];
      },
    });
    await mediator.runQuery({ rawSql: SELECT_D1_LAT_SQL });
    _clearActivityMocks();

    const acquireStarted = _createDeferred();
    const finishAcquire = _createDeferred<unknown>();
    const leaseCapture = _captureNextQueryLease();
    acquireMock.mockImplementationOnce(() => {
      acquireStarted.resolve();
      return finishAcquire.promise;
    });

    const queryPromise = mediator.runQuery({ rawSql: SELECT_D1_WIDER_SQL });
    try {
      await acquireStarted.promise;
      LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
      finishAcquire.reject(new Error("401 unauthorized"));

      await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
      expect(_getDroppedTablesUnderLease(leaseCapture.getLease())).toEqual([
        DATASET_1,
      ]);
      expect(inMemoryTables.has(DATASET_1)).toBe(false);
      expect(loadParquetMock).not.toHaveBeenCalled();
      expect(runRawQueryMock).not.toHaveBeenCalled();
    } finally {
      finishAcquire.resolve(undefined);
      await queryPromise.catch(() => {});
    }
  });
});
