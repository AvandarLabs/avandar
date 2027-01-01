/**
 * Executed Node DuckDB integration proof that a browser reconnect or desktop
 * mirror refresh during a dataset load keeps location columns in the query
 * result, and that reconnects leave views without location settings alone.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireMock,
  BASE_TTL_MS,
  buildLocationRowsSql,
  createExecutedLocationMediator,
  foundLocationsGetAllByDatasetIdMock,
  KNOWN_FOUND_LOCATION,
  KNOWN_ROW_SQL,
  loadParquetSpy,
  locationSettingsGetByDatasetIdMock,
  resetExecutedLocationRefreshState,
  runWithExecutedNodeDuckDb,
} from "@/clients/__tests__/locationRefresh.executed.mocks";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const SELECT_ALL_SQL = `SELECT * FROM "${LOCATED_DATASET_ID}"`;
const ORDINARY_ROW = { row_id: 1, street: "123 Main St", city: "Bogota" };
const LOCATED_ROW = {
  ...ORDINARY_ROW,
  latitude: 4.6097,
  longitude: -74.0817,
  location_match: "address",
};

/** Answers the next settings read only after the browser reconnects. */
function _reconnectDuringNextSettingsRead(
  settings: DatasetGeocodingBinding.T | undefined,
): void {
  locationSettingsGetByDatasetIdMock.mockImplementationOnce(async () => {
    LocationReadScope.onReconnect();
    return settings;
  });
}

async function _runSelectAll(
  options: Readonly<{
    harness: NodeDuckDbHarness;
    relationCache: InMemoryRelationCache;
  }>,
): Promise<ReadonlyArray<Readonly<Record<string, unknown>>>> {
  const parquetBlob = await options.harness.writeParquetBlobFromSql(
    buildLocationRowsSql([KNOWN_ROW_SQL]),
  );
  acquireMock.mockResolvedValue({
    ref: { kind: "dataset", id: LOCATED_DATASET_ID },
    parquetBlob,
    sourceVersion: undefined,
    maxAgeMs: BASE_TTL_MS,
  });
  const mediator = await createExecutedLocationMediator(options.relationCache);
  const result = await mediator.runQuery({ rawSql: SELECT_ALL_SQL });
  return result.data;
}

beforeEach(() => {
  resetExecutedLocationRefreshState();
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([KNOWN_FOUND_LOCATION]);
});

afterEach(() => {
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("browser reconnect during a dataset load, executed", () => {
  it("returns location columns when the browser reconnects during the settings read", async () => {
    await runWithExecutedNodeDuckDb(async (context) => {
      const generationBefore = LocationReadScope.getSessionGeneration();
      _reconnectDuringNextSettingsRead(makeLocationSettingsForTest());

      expect(await _runSelectAll(context)).toEqual([LOCATED_ROW]);
      expect(LocationReadScope.getSessionGeneration()).toBe(generationBefore);
    });
  });

  it("returns location columns when the browser reconnects during two settings reads in a row", async () => {
    await runWithExecutedNodeDuckDb(async (context) => {
      _reconnectDuringNextSettingsRead(makeLocationSettingsForTest());
      _reconnectDuringNextSettingsRead(makeLocationSettingsForTest());

      expect(await _runSelectAll(context)).toEqual([LOCATED_ROW]);
    });
  });

  it("returns location columns when the desktop mirror refreshes during the settings read", async () => {
    await runWithExecutedNodeDuckDb(async (context) => {
      locationSettingsGetByDatasetIdMock.mockImplementationOnce(async () => {
        LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
          mirrorRefreshed: true,
        });
        return makeLocationSettingsForTest();
      });

      expect(await _runSelectAll(context)).toEqual([LOCATED_ROW]);
    });
  });

  it("uses the settings read after the reconnect instead of the interrupted answer", async () => {
    await runWithExecutedNodeDuckDb(async (context) => {
      _reconnectDuringNextSettingsRead(undefined);

      expect(await _runSelectAll(context)).toEqual([LOCATED_ROW]);
      expect(locationSettingsGetByDatasetIdMock).toHaveBeenCalledTimes(2);
    });
  });

  it("returns only stored columns when the settings read fails without a reconnect", async () => {
    await runWithExecutedNodeDuckDb(async (context) => {
      locationSettingsGetByDatasetIdMock.mockRejectedValueOnce(
        new Error("settings unavailable"),
      );

      expect(await _runSelectAll(context)).toEqual([ORDINARY_ROW]);
      expect(locationSettingsGetByDatasetIdMock).toHaveBeenCalledTimes(1);
    });
  });

  it("loads a dataset without settings once when the browser reconnects during the settings read and again during the query", async () => {
    await runWithExecutedNodeDuckDb(async (context) => {
      const { harness } = context;
      locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
      _reconnectDuringNextSettingsRead(undefined);
      const dropSpy = vi.spyOn(harness, "dropTableViewAndFile");
      const runRawQuery = harness.runRawQuery.bind(harness);
      const runSpy = vi
        .spyOn(harness, "runRawQuery")
        .mockImplementation(async (sql, options) => {
          LocationReadScope.onReconnect();
          return await runRawQuery(sql, options);
        });

      expect(await _runSelectAll(context)).toEqual([ORDINARY_ROW]);
      expect(runSpy).toHaveBeenCalledTimes(1);
      expect(loadParquetSpy).toHaveBeenCalledTimes(1);
      expect(dropSpy).not.toHaveBeenCalled();
    });
  });
});
