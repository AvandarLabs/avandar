/**
 * Integration tests verifying deterministic location projection key reloads
 * across found-location updates, settings edits, null reset, binding/found
 * failures and recovery, and identical snapshot reuse without refetching
 * unchanged cached bytes.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  FOUND_LOCATION_ID,
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  ACQUIRED_PARQUET_BLOB,
  acquireMock,
  createLocatedWorkspaceMediator,
  csvSourceGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  resetLocatedCoverageTestState,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import {
  getColumnReplacementsFromColumns,
  getProjectionKey,
} from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const SECOND_FOUND_ID =
  "55555555-5555-4555-8555-555555555502" as GeocodedAddress.Id;
const FOUND_QUERY_KEY = GeocodedAddressClient.QueryKeys.getAllByDatasetId({
  datasetId: LOCATED_DATASET_ID,
});
const BINDING_QUERY_KEY =
  DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
    datasetId: LOCATED_DATASET_ID,
  });
const SELECT_LATITUDE_SQL = `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`;
const SELECT_STREET_SQL = `SELECT "street" FROM "${LOCATED_DATASET_ID}"`;
const STALE_ADVANCE_MS = 7 * 60 * 1000;

let relationCache: InMemoryRelationCache;
let locationQueryClient: QueryClient;
let currentNow = 1_700_000_000_000;

function _makeManualFoundRow(
  overrides: Readonly<Partial<GeocodedAddress.T>> = {},
): GeocodedAddress.T {
  return makeFoundLocationForTest({
    id: FOUND_LOCATION_ID,
    source: "manual",
    precision: undefined,
    matchedLevel: undefined,
    confidence: undefined,
    ...overrides,
  });
}

function _getLoadKeysAt(callIndex: number): string[] {
  const load = loadParquetMock.mock.calls[callIndex]?.[0] as Record<
    string,
    unknown
  >;
  return Object.keys(load).sort();
}

function _mockLocatedCsvSource(maxAgeMs?: number): void {
  datasetGetAllMock.mockResolvedValue([
    {
      id: LOCATED_DATASET_ID,
      name: "located-csv",
      sourceType: "csv_file",
      workspaceId: LOCATED_WORKSPACE_ID,
    },
  ]);
  csvSourceGetAllMock.mockResolvedValue([{ datasetId: LOCATED_DATASET_ID }]);
  acquireMock.mockResolvedValue({
    ref: { kind: "dataset", id: LOCATED_DATASET_ID },
    parquetBlob: ACQUIRED_PARQUET_BLOB,
    sourceVersion: undefined,
    maxAgeMs,
  });
}

async function _seedLocatedStorageBytes(
  options: Readonly<{
    columns?: readonly string[] | "all";
    staleAt?: number;
  }> = {},
): Promise<void> {
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: options.columns ?? ["city", "street"],
    payload: ACQUIRED_PARQUET_BLOB,
    staleAt: options.staleAt,
  });
}

async function _warmJoinedView() {
  const mediator = await createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async () => {
      return [LOCATED_DATASET_ID];
    },
  });
  await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });
  getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
  return mediator;
}

function _expireCachedLocationQueries(): void {
  currentNow += STALE_ADVANCE_MS;
}

beforeEach(async () => {
  currentNow = 1_700_000_000_000;
  relationCache = resetLocatedCoverageTestState();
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
  _mockLocatedCsvSource();
  await _seedLocatedStorageBytes();
});

afterEach(() => {
  vi.restoreAllMocks();
  locationQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator location projection reloads", () => {
  it("loads once for identical snapshots without refetching cached bytes", async () => {
    const mediator = await _warmJoinedView();

    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(1);
    expect(acquireMock).not.toHaveBeenCalled();
    expect(foundLocationsGetAllByDatasetIdMock).toHaveBeenCalledTimes(2);
  });

  it("rebuilds once after a completed run adds rows while preserving coverage and freshness", async () => {
    const staleAt = currentNow + 30 * 60 * 1000;
    await _seedLocatedStorageBytes({ columns: ["city", "street"], staleAt });
    foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([]);
    const mediator = await _warmJoinedView();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([
      makeFoundLocationForTest(),
    ]);
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(loadParquetMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        locationJoin: expect.objectContaining({ lookupRowCount: 1 }),
      }),
    );
    expect(acquireMock).not.toHaveBeenCalled();
    expect(QueryableRelationColumns.getColumns(LOCATED_DATASET_ID)).toEqual([
      "city",
      "street",
    ]);
    expect(
      QueryableRelationColumns.getEarliestStaleAt([LOCATED_DATASET_ID]),
    ).toBe(staleAt);
  });

  it("rebuilds once after a same-count hand edit changes an existing row", async () => {
    const mediator = await _warmJoinedView();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([
      _makeManualFoundRow({
        latitude: 51.501,
        longitude: -0.142,
        updatedAt: "2026-12-20T11:00:00.000Z",
      }),
    ]);
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(loadParquetMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        locationJoin: expect.objectContaining({
          lookupRowCount: 1,
          lookupCsvText: expect.stringContaining("placed by hand"),
        }),
      }),
    );
    expect(acquireMock).not.toHaveBeenCalled();
  });

  it("rebuilds once after clearing a manual row and after an empty refresh", async () => {
    const secondRow = makeFoundLocationForTest({
      id: SECOND_FOUND_ID,
      addressKey: "10 downing st, london",
      addressText: "10 Downing St, London",
    });
    foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([
      _makeManualFoundRow(),
      secondRow,
    ]);
    const mediator = await _warmJoinedView();

    foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([secondRow]);
    await locationQueryClient.invalidateQueries({
      queryKey: FOUND_QUERY_KEY,
      refetchType: "none",
    });
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    expect(loadParquetMock).toHaveBeenCalledTimes(2);

    foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([]);
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(3);
    expect(loadParquetMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        locationJoin: expect.objectContaining({ lookupRowCount: 0 }),
      }),
    );
    expect(acquireMock).not.toHaveBeenCalled();
  });

  it("rebuilds once after settings column reorder and after country change", async () => {
    const mediator = await _warmJoinedView();

    locationSettingsGetByDatasetIdMock.mockResolvedValue(
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_CITY_COLUMN_ID, LOCATED_STREET_COLUMN_ID],
      }),
    );
    await locationQueryClient.invalidateQueries({
      queryKey: BINDING_QUERY_KEY,
      refetchType: "none",
    });
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });
    expect(loadParquetMock).toHaveBeenCalledTimes(2);

    locationSettingsGetByDatasetIdMock.mockResolvedValue(
      makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_CITY_COLUMN_ID, LOCATED_STREET_COLUMN_ID],
        countryCode: "us",
      }),
    );
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(3);
    expect(acquireMock).not.toHaveBeenCalled();
  });

  it("rebuilds unjoined on null reset with the exact base projection key", async () => {
    const mediator = await _warmJoinedView();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
    _expireCachedLocationQueries();
    const rememberSpy = vi.spyOn(QueryableRelationColumns, "remember");
    await mediator.runQuery({ rawSql: SELECT_STREET_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(_getLoadKeysAt(1)).toEqual([
      "blob",
      "columnReplacements",
      "datasetDuckDbLease",
      "tableName",
    ]);
    const expectedBaseKey = getProjectionKey(
      getColumnReplacementsFromColumns([]),
    );
    expect(rememberSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetId: LOCATED_DATASET_ID,
        projectionKey: expectedBaseKey,
      }),
    );
    expect(LocationReadScope.getTrackedJoinedDatasetIds()).not.toContain(
      LOCATED_DATASET_ID,
    );

    await mediator.runQuery({ rawSql: SELECT_STREET_SQL });
    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(acquireMock).not.toHaveBeenCalled();
  });

  it("retires a joined view on binding failure and rebuilds joined on recovery", async () => {
    await _seedLocatedStorageBytes({ columns: "all" });
    const mediator = await _warmJoinedView();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    locationSettingsGetByDatasetIdMock.mockRejectedValueOnce(
      new Error("settings outage"),
    );
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_STREET_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(_getLoadKeysAt(1)).not.toContain("locationJoin");
    expect(LocationReadScope.getTrackedJoinedDatasetIds()).not.toContain(
      LOCATED_DATASET_ID,
    );

    locationSettingsGetByDatasetIdMock.mockResolvedValue(
      makeLocationSettingsForTest(),
    );
    foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
      makeFoundLocationForTest(),
    ]);
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(3);
    expect(loadParquetMock.mock.calls[2]?.[0]).toEqual(
      expect.objectContaining({
        locationJoin: expect.objectContaining({ lookupRowCount: 1 }),
      }),
    );
    expect(acquireMock).not.toHaveBeenCalled();
  });

  it("retires a joined view on found-locations failure and rebuilds joined on recovery", async () => {
    const mediator = await _warmJoinedView();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);

    foundLocationsGetAllByDatasetIdMock.mockRejectedValueOnce(
      new Error("found rows outage"),
    );
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_STREET_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(_getLoadKeysAt(1)).not.toContain("locationJoin");

    foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([
      makeFoundLocationForTest(),
    ]);
    _expireCachedLocationQueries();
    await mediator.runQuery({ rawSql: SELECT_LATITUDE_SQL });

    expect(loadParquetMock).toHaveBeenCalledTimes(3);
    expect(loadParquetMock.mock.calls[2]?.[0]).toEqual(
      expect.objectContaining({
        locationJoin: expect.objectContaining({ lookupRowCount: 1 }),
      }),
    );
    expect(acquireMock).not.toHaveBeenCalled();
  });
});
