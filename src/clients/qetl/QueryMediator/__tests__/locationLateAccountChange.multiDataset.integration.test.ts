/**
 * Multi-dataset mid-load late-account-change integration tests proving
 * `loadRelationBytes` waits for every started `loadParquet` call to settle
 * while the lease is still held before retiring obsolete views, including when
 * an earlier sibling fails with a non-scope error after scope changes.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACQUIRED_PARQUET_BLOB,
  createLocatedWorkspaceMediator,
  datasetColumnGetAllMock,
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
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  markLocationLookupTracked,
  resetTrackedLocationLookupsForTest,
} from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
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

const D2_STREET_ID = "33333333-3333-4333-8333-333333333401" as DatasetColumn.Id;
const D2_CITY_ID = "33333333-3333-4333-8333-333333333402" as DatasetColumn.Id;
const D2_LAT_ID = "33333333-3333-4333-8333-333333333403" as DatasetColumn.Id;
const D2_LON_ID = "33333333-3333-4333-8333-333333333404" as DatasetColumn.Id;
const D2_MATCH_ID = "33333333-3333-4333-8333-333333333405" as DatasetColumn.Id;
const D2_SETTINGS_ID =
  "44444444-4444-4444-8444-444444444402" as DatasetGeocodingBinding.Id;
const D2_FOUND_ID =
  "55555555-5555-4555-8555-555555555509" as GeocodedAddress.Id;

const MULTI_JOIN_SQL = [
  `SELECT a."latitude", b."latitude" AS lat2`,
  `FROM "${DATASET_1}" a JOIN "${DATASET_2}" b ON a."city" = b."city"`,
].join(" ");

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

function _makeDataset2Columns(): DatasetColumn.T[] {
  const specs: ReadonlyArray<
    Readonly<{ id: DatasetColumn.Id; name: string; isDouble?: boolean }>
  > = [
    { id: D2_STREET_ID, name: "street" },
    { id: D2_CITY_ID, name: "city" },
    { id: D2_LAT_ID, name: "latitude", isDouble: true },
    { id: D2_LON_ID, name: "longitude", isDouble: true },
    { id: D2_MATCH_ID, name: "location_match" },
  ];
  return specs.map((spec, columnIdx) => {
    return makeLocatedColumnForTest({
      id: spec.id,
      datasetId: DATASET_2,
      originalName: spec.name,
      name: spec.name,
      columnIdx,
      ...(spec.isDouble === true
        ? {
            originalDataType: "DOUBLE",
            detectedDataType: "DOUBLE",
            dataType: "double",
          }
        : {}),
    });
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

async function _seedBothDatasetsForUser(principal: string): Promise<void> {
  await Promise.all(
    [DATASET_1, DATASET_2].map((datasetId) => {
      return relationCache.write({
        identity: {
          principal: principal as typeof LOCATED_PRINCIPAL_KEY,
          relation: { kind: "dataset", id: datasetId },
          definition: undefined,
          sourceVersion: undefined,
        },
        columns: "all",
        payload: ACQUIRED_PARQUET_BLOB,
        staleAt: undefined,
      });
    }),
  );
}

async function _createUserBD2Mediator() {
  const { QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator");
  return QueryMediatorFactory.create("QueryMediator", {
    state: {
      workspaceAuthorization: {
        userId: USER_B,
        workspaceId: LOCATED_WORKSPACE_ID,
        sessionGeneration: LocationReadScope.getSessionGeneration(),
        workspaceEpoch: LocationReadScope.getWorkspaceEpoch(
          LOCATED_WORKSPACE_ID,
        ),
      },
      getQueryDependencies: async () => {
        return [DATASET_2];
      },
      relationCache,
      principalKey: `w:${LOCATED_WORKSPACE_ID}:${USER_B}`,
    },
  });
}

async function _assertUserBOrdinaryQueryOnD2ReloadsFresh(): Promise<void> {
  locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([]);
  datasetColumnGetAllMock.mockResolvedValue([
    makeLocatedColumnForTest({
      id: D2_STREET_ID,
      datasetId: DATASET_2,
      originalName: "street",
      name: "street",
    }),
  ]);
  await _seedBothDatasetsForUser(`w:${LOCATED_WORKSPACE_ID}:${USER_B}`);
  const userBMediator = await _createUserBD2Mediator();
  const loadsBeforeUserB = loadParquetMock.mock.calls.length;
  runRawQueryMock.mockResolvedValueOnce({ data: [{ street: "User B D2" }] });

  const result = await userBMediator.runQuery({
    rawSql: `SELECT "street" FROM "${DATASET_2}"`,
  });

  expect(result).toEqual({ data: [{ street: "User B D2" }] });
  expect(loadParquetMock).toHaveBeenCalledTimes(loadsBeforeUserB + 1);
  const userBLoad = loadParquetMock.mock.calls[loadsBeforeUserB]?.[0] as Record<
    string,
    unknown
  >;
  expect(userBLoad.tableName).toBe(DATASET_2);
  expect(Object.keys(userBLoad)).not.toContain("locationJoin");
}

function _configureTwoLocatedDatasets(): void {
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
}

beforeEach(async () => {
  inMemoryTables = new Set<string>();
  relationCache = resetLocatedCoverageTestState();
  resetTrackedLocationLookupsForTest();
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
  _configureTwoLocatedDatasets();
  await _seedBothDatasetsForUser(LOCATED_PRINCIPAL_KEY);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

async function _createTwoDatasetMediator() {
  return await createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async () => {
      return [DATASET_1, DATASET_2];
    },
    getDuckDbLeaseDatasetIds: async () => {
      return [DATASET_1, DATASET_2];
    },
  });
}

function _recordLoadedTable(datasetId: Dataset.Id): void {
  inMemoryTables.add(datasetId);
  DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(datasetId);
}

describe("QueryMediator multi-dataset mid-load late account changes", () => {
  it("waits for a slower sibling load to settle under the lease before retiring both datasets", async () => {
    const events: string[] = [];
    const d1Started = _createDeferred();
    const d2Started = _createDeferred();
    const finishD1 = _createDeferred<{ locationLoadStatus: "joined" }>();
    const finishD2 = _createDeferred<{ locationLoadStatus: "joined" }>();
    let observedLease: DatasetDuckDbLease | undefined;

    loadParquetMock.mockImplementation(
      async (options: {
        tableName: string;
        datasetDuckDbLease: DatasetDuckDbLease;
      }) => {
        observedLease = options.datasetDuckDbLease;
        if (options.tableName === DATASET_1) {
          d1Started.resolve();
          const d1Result = await finishD1.promise;
          _recordLoadedTable(DATASET_1);
          events.push("d1-load-done");
          return d1Result;
        }
        markLocationLookupTracked(DATASET_2);
        d2Started.resolve();
        const d2Result = await finishD2.promise;
        _recordLoadedTable(DATASET_2);
        events.push("d2-load-done");
        return d2Result;
      },
    );
    dropTableViewAndFileMock.mockImplementation(
      async (options: { tableOrViewName: string }) => {
        events.push(`drop-${options.tableOrViewName}`);
        inMemoryTables.delete(options.tableOrViewName);
      },
    );

    const mediatorA = await _createTwoDatasetMediator();
    const queryA = mediatorA.runQuery({ rawSql: MULTI_JOIN_SQL });
    let querySettled = false;
    void queryA.then(
      () => {
        querySettled = true;
      },
      () => {
        querySettled = true;
      },
    );

    try {
      await Promise.all([d1Started.promise, d2Started.promise]);
      LocationReadScope.onAuthChange("SIGNED_IN", USER_B);

      finishD1.resolve({ locationLoadStatus: "joined" });
      await new Promise((resolve) => {
        setTimeout(resolve, 15);
      });
      expect(querySettled).toBe(false);
      expect(dropTableViewAndFileMock).not.toHaveBeenCalled();

      finishD2.resolve({ locationLoadStatus: "joined" });
      await expect(queryA).rejects.toBeInstanceOf(LocationReadScopeError);
      await LocationReadScope.flushPendingCleanups();

      expect(events.indexOf("d2-load-done")).toBeGreaterThan(-1);
      expect(events.indexOf(`drop-${DATASET_2}`)).toBeGreaterThan(
        events.indexOf("d2-load-done"),
      );
      expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
        tableOrViewName: DATASET_1,
        datasetDuckDbLease: observedLease,
      });
      expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
        tableOrViewName: DATASET_2,
        datasetDuckDbLease: observedLease,
      });
      expect(inMemoryTables.has(DATASET_1)).toBe(false);
      expect(inMemoryTables.has(DATASET_2)).toBe(false);
      expect(runRawQueryMock).not.toHaveBeenCalled();

      await _assertUserBOrdinaryQueryOnD2ReloadsFresh();
    } finally {
      finishD1.resolve({ locationLoadStatus: "joined" });
      finishD2.resolve({ locationLoadStatus: "joined" });
      await queryA.catch(() => {});
    }
  });

  it("retires touched siblings and throws LocationReadScopeError when a sibling fails with a non-scope error after scope changes", async () => {
    const d1Started = _createDeferred();
    const d2Started = _createDeferred();
    const finishD1 = _createDeferred<{ locationLoadStatus: "joined" }>();
    const finishD2 = _createDeferred<{ locationLoadStatus: "joined" }>();
    let observedLease: DatasetDuckDbLease | undefined;

    loadParquetMock.mockImplementation(
      async (options: {
        tableName: string;
        datasetDuckDbLease: DatasetDuckDbLease;
      }) => {
        observedLease = options.datasetDuckDbLease;
        if (options.tableName === DATASET_1) {
          d1Started.resolve();
          return await finishD1.promise;
        }
        d2Started.resolve();
        const d2Result = await finishD2.promise;
        _recordLoadedTable(DATASET_2);
        return d2Result;
      },
    );

    const mediatorA = await _createTwoDatasetMediator();
    const queryA = mediatorA.runQuery({ rawSql: MULTI_JOIN_SQL });
    await Promise.all([d1Started.promise, d2Started.promise]);
    LocationReadScope.onAuthChange("SIGNED_IN", USER_B);

    finishD1.reject(new Error("corrupt parquet stream"));
    finishD2.resolve({ locationLoadStatus: "joined" });

    await expect(queryA).rejects.toBeInstanceOf(LocationReadScopeError);
    await LocationReadScope.flushPendingCleanups();
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
      tableOrViewName: DATASET_2,
      datasetDuckDbLease: observedLease,
    });
    expect(inMemoryTables.has(DATASET_2)).toBe(false);

    await _assertUserBOrdinaryQueryOnD2ReloadsFresh();
  });
});
