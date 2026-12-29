/**
 * Integration tests proving a single-dataset mid-load revocation or partial
 * sibling load failure retires uncommitted sibling DuckDB views under the
 * held lease so subsequent ordinary or wider queries reload fresh.
 */

import { QueryClient } from "@tanstack/react-query";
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
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const DATASET_1 = LOCATED_DATASET_ID;
const DATASET_2 = EXTRA_LEASE_DATASET_ID;

const D2_STREET_ID = "33333333-3333-4333-8333-333333333501" as DatasetColumn.Id;
const D2_CITY_ID = "33333333-3333-4333-8333-333333333502" as DatasetColumn.Id;
const D2_LAT_ID = "33333333-3333-4333-8333-333333333503" as DatasetColumn.Id;
const D2_LON_ID = "33333333-3333-4333-8333-333333333504" as DatasetColumn.Id;
const D2_MATCH_ID = "33333333-3333-4333-8333-333333333505" as DatasetColumn.Id;
const D2_SETTINGS_ID =
  "44444444-4444-4444-8444-444444444502" as DatasetGeocodingBinding.Id;
const D2_FOUND_ID =
  "55555555-5555-4555-8555-555555555519" as GeocodedAddress.Id;

const MULTI_JOIN_SQL = [
  `SELECT a."latitude", b."latitude" AS lat2`,
  `FROM "${DATASET_1}" a JOIN "${DATASET_2}" b ON a."city" = b."city"`,
].join(" ");

let relationCache: InMemoryRelationCache;
let locationQueryClient: QueryClient;
let inMemoryTables: Set<string>;
let currentNow = 1_700_000_000_000;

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

function _recordLoadedTable(datasetId: Dataset.Id): void {
  inMemoryTables.add(datasetId);
  DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(datasetId);
}

async function _seedBothDatasets(): Promise<void> {
  await Promise.all(
    [DATASET_1, DATASET_2].map((datasetId) => {
      return relationCache.write({
        identity: {
          principal: LOCATED_PRINCIPAL_KEY,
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

async function _assertFollowUpUnboundQueryOnD2ReloadsFresh(): Promise<void> {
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
  currentNow += 7 * 60 * 1000;
  locationQueryClient.clear();

  const followUpMediator = await createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async () => {
      return [DATASET_2];
    },
    getDuckDbLeaseDatasetIds: async () => {
      return [DATASET_2];
    },
  });
  const loadsBeforeFollowUp = loadParquetMock.mock.calls.length;
  runRawQueryMock.mockResolvedValueOnce({ data: [{ street: "Fresh D2" }] });

  const followUpResult = await followUpMediator.runQuery({
    rawSql: `SELECT "street" FROM "${DATASET_2}"`,
  });

  expect(followUpResult).toEqual({ data: [{ street: "Fresh D2" }] });
  expect(loadParquetMock).toHaveBeenCalledTimes(loadsBeforeFollowUp + 1);
  const followUpLoad = loadParquetMock.mock.calls[
    loadsBeforeFollowUp
  ]?.[0] as Record<string, unknown>;
  expect(followUpLoad.tableName).toBe(DATASET_2);
  expect(Object.keys(followUpLoad)).not.toContain("locationJoin");
}

beforeEach(async () => {
  currentNow = 1_700_000_000_000;
  inMemoryTables = new Set<string>();
  relationCache = resetLocatedCoverageTestState();
  resetTrackedLocationLookupsForTest();
  locationQueryClient = new QueryClient({
    defaultOptions: {
      queries: { staleTime: 6 * 60 * 1000, retry: false },
    },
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
  vi.spyOn(Date, "now").mockImplementation(() => {
    return currentNow;
  });
  getTableOrViewNamesMock.mockImplementation(async () => {
    return Array.from(inMemoryTables);
  });
  loadParquetMock.mockImplementation(async (options: { tableName: string }) => {
    _recordLoadedTable(options.tableName as Dataset.Id);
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
  await _seedBothDatasets();
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  locationQueryClient.clear();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator single-dataset mid-load revocation and uncommitted sibling retirement", () => {
  it("retires uncommitted sibling DATASET_2 under the lease when only DATASET_1 is revoked mid-load", async () => {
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
          return d1Result;
        }
        markLocationLookupTracked(DATASET_2);
        d2Started.resolve();
        const d2Result = await finishD2.promise;
        _recordLoadedTable(DATASET_2);
        return d2Result;
      },
    );

    const mediator = await _createTwoDatasetMediator();
    const queryPromise = mediator.runQuery({ rawSql: MULTI_JOIN_SQL });
    try {
      await Promise.all([d1Started.promise, d2Started.promise]);
      LocationReadScope.revoke(DATASET_1);

      finishD1.resolve({ locationLoadStatus: "joined" });
      finishD2.resolve({ locationLoadStatus: "joined" });

      await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
      await LocationReadScope.flushPendingCleanups();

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

      await _assertFollowUpUnboundQueryOnD2ReloadsFresh();
    } finally {
      finishD1.resolve({ locationLoadStatus: "joined" });
      finishD2.resolve({ locationLoadStatus: "joined" });
      await queryPromise.catch(() => {});
    }
  });

  it("retires only the uncommitted failed sibling when a non-scope load error occurs after touching DuckDB", async () => {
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
          _recordLoadedTable(DATASET_1);
          return await finishD1.promise;
        }
        d2Started.resolve();
        const d2Result = await finishD2.promise;
        _recordLoadedTable(DATASET_2);
        return d2Result;
      },
    );

    const mediator = await _createTwoDatasetMediator();
    const queryPromise = mediator.runQuery({ rawSql: MULTI_JOIN_SQL });
    await Promise.all([d1Started.promise, d2Started.promise]);

    finishD1.reject(new Error("post-write failure"));
    finishD2.resolve({ locationLoadStatus: "joined" });

    await expect(queryPromise).rejects.toThrow("post-write failure");
    expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
      tableOrViewName: DATASET_1,
      datasetDuckDbLease: observedLease,
    });
    expect(dropTableViewAndFileMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ tableOrViewName: DATASET_2 }),
    );
    expect(inMemoryTables.has(DATASET_1)).toBe(false);
    expect(inMemoryTables.has(DATASET_2)).toBe(true);
  });
});
