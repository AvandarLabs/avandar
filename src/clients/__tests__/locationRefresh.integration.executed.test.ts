/**
 * Executed Node DuckDB integration proof for row replacement against a fixed
 * found-location lookup (`[known, removed] -> [known, new] -> [removed, new]`),
 * live projection rebuilds from unchanged stored Parquet bytes, and virtual
 * dataset queries over located sources preserving materialization TTL.
 */

import { promiseMapSequential } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireMock,
  BASE_TTL_MS,
  makeLocationRowsSqlFromRowTuples,
  createExecutedLocationMediator,
  foundLocationsGetAllByDatasetIdMock,
  KNOWN_FOUND_LOCATION,
  KNOWN_ROW_SQL,
  loadParquetSpy,
  NEW_ROW_SQL,
  REMOVED_FOUND_LOCATION,
  REMOVED_ROW_SQL,
  resetExecutedLocationRefreshState,
  runWithExecutedNodeDuckDb,
  VIRTUAL_DATASET_ID,
} from "@/clients/__tests__/locationRefresh.executed.mocks";
import { getLocationLookupTableName } from "@/clients/DuckDbClient/duckDbSqlText";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { IQueryMediator } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

type RefreshPhase = Readonly<{
  blob: Blob;
  expected: ReadonlyArray<readonly unknown[]>;
}>;

type AssertRefreshPhaseOptions = Readonly<{
  harness: NodeDuckDbHarness;
  mediator: IQueryMediator;
  phase: RefreshPhase;
  relationCache: InMemoryRelationCache;
  selectSql: string;
}>;

function _projectRowTuples(
  result: QueryResult.T<Record<string, unknown>>,
): Array<readonly unknown[]> {
  return result.data.map((row) => {
    return [row.row_id, row.latitude, row.longitude, row.location_match];
  });
}

async function _writeCachedDatasetBlob(
  options: Readonly<{ relationCache: InMemoryRelationCache; blob: Blob }>,
): Promise<void> {
  await options.relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: options.blob,
    staleAt: undefined,
  });
}

async function _buildRefreshPhases(
  harness: NodeDuckDbHarness,
): Promise<RefreshPhase[]> {
  return [
    {
      blob: await harness.writeParquetBlobFromSql(
        makeLocationRowsSqlFromRowTuples([KNOWN_ROW_SQL, REMOVED_ROW_SQL]),
      ),
      expected: [
        [1, 4.6097, -74.0817, "address"],
        [2, -12.0464, -77.0428, "placed by hand"],
      ],
    },
    {
      blob: await harness.writeParquetBlobFromSql(
        makeLocationRowsSqlFromRowTuples([KNOWN_ROW_SQL, NEW_ROW_SQL]),
      ),
      expected: [
        [1, 4.6097, -74.0817, "address"],
        [3, null, null, null],
      ],
    },
    {
      blob: await harness.writeParquetBlobFromSql(
        makeLocationRowsSqlFromRowTuples([REMOVED_ROW_SQL, NEW_ROW_SQL]),
      ),
      expected: [
        [2, -12.0464, -77.0428, "placed by hand"],
        [3, null, null, null],
      ],
    },
  ];
}

async function _assertRefreshPhase(
  options: AssertRefreshPhaseOptions,
): Promise<void> {
  const { harness, mediator, phase, relationCache, selectSql } = options;
  const beforeBytes = new Uint8Array(await phase.blob.arrayBuffer());
  await _writeCachedDatasetBlob({ relationCache, blob: phase.blob });
  QueryableRelationColumns.markReloadRequired(LOCATED_DATASET_ID);

  const result = await mediator.runQuery({ rawSql: selectSql });

  expect(_projectRowTuples(result)).toEqual(phase.expected);
  const rowsViewCount = await harness.readRows(
    `SELECT count(*)::INTEGER AS total FROM "ava_rows_${LOCATED_DATASET_ID}"`,
  );
  expect(rowsViewCount).toEqual([{ total: 2 }]);
  expect(await harness.countParquetBlobRows(phase.blob)).toBe(2);
  expect(await harness.describeParquetBlob(phase.blob)).toEqual([
    "row_id",
    "street",
    "city",
  ]);
  expect(new Uint8Array(await phase.blob.arrayBuffer())).toEqual(beforeBytes);
}

function _makeManualHandEditLocation(): GeocodedAddress.T {
  return makeFoundLocationForTest({
    id: FOUND_LOCATION_ID,
    addressKey: "123 main st, bogota",
    addressText: "123 Main St, Bogota",
    latitude: 4.65,
    longitude: -74.05,
    source: "manual",
    precision: undefined,
    matchedLevel: undefined,
    confidence: undefined,
    updatedAt: "2026-12-20T12:00:00.000Z",
  });
}

async function _assertVirtualDatasetLoadMetadata(
  options: Readonly<{ harness: NodeDuckDbHarness; expectedStaleAt: number }>,
): Promise<void> {
  const tablesAndViews = await options.harness.getTableOrViewNames();
  expect(tablesAndViews).toContain(
    getLocationLookupTableName(LOCATED_DATASET_ID),
  );
  expect(tablesAndViews).not.toContain(
    getLocationLookupTableName(VIRTUAL_DATASET_ID),
  );
  const virtualLoadCall = loadParquetSpy.mock.calls.find((call) => {
    return call[0]?.tableName === VIRTUAL_DATASET_ID;
  })?.[0] as Record<string, unknown>;
  expect(Object.keys(virtualLoadCall)).not.toContain("locationJoin");
  expect(
    QueryableRelationColumns.getEarliestStaleAt([VIRTUAL_DATASET_ID]),
  ).toBe(options.expectedStaleAt);
}

beforeEach(() => {
  resetExecutedLocationRefreshState();
});

afterEach(() => {
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

async function _prepareVirtualBaseSource(harness: NodeDuckDbHarness) {
  const blobV1 = await harness.writeParquetBlobFromSql(
    makeLocationRowsSqlFromRowTuples([KNOWN_ROW_SQL, REMOVED_ROW_SQL]),
  );
  const blobV2 = await harness.writeParquetBlobFromSql(
    makeLocationRowsSqlFromRowTuples([KNOWN_ROW_SQL, NEW_ROW_SQL]),
  );
  let activeBlob = blobV1;
  acquireMock.mockImplementation(async () => {
    return {
      ref: { kind: "dataset", id: LOCATED_DATASET_ID },
      parquetBlob: activeBlob,
      sourceVersion: undefined,
      maxAgeMs: BASE_TTL_MS,
    };
  });
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
    KNOWN_FOUND_LOCATION,
    REMOVED_FOUND_LOCATION,
  ]);
  return {
    switchToBlobV2: () => {
      activeBlob = blobV2;
    },
  };
}

describe("location refresh and virtual dataset integration, executed", () => {
  it("replaces file rows [known,removed] -> [known,new] -> [removed,new] against the same lookup with zero edits or deletions", async () => {
    await runWithExecutedNodeDuckDb(async ({ harness, relationCache }) => {
      const storedFoundRows = [KNOWN_FOUND_LOCATION, REMOVED_FOUND_LOCATION];
      foundLocationsGetAllByDatasetIdMock.mockImplementation(async () => {
        return [...storedFoundRows];
      });
      const phases = await _buildRefreshPhases(harness);
      const mediator = await createExecutedLocationMediator(relationCache);
      const selectSql = `SELECT row_id, latitude, longitude, location_match FROM "${LOCATED_DATASET_ID}" ORDER BY row_id`;

      await promiseMapSequential(phases, (phase) => {
        return _assertRefreshPhase({
          harness,
          mediator,
          phase,
          relationCache,
          selectSql,
        });
      });

      expect(storedFoundRows).toEqual([
        KNOWN_FOUND_LOCATION,
        REMOVED_FOUND_LOCATION,
      ]);
      expect(foundLocationsGetAllByDatasetIdMock).toHaveBeenCalledTimes(1);
      expect(acquireMock).not.toHaveBeenCalled();
    });
  });

  it("joins found locations to a replaced file by its own columns, not those of the file before it", async () => {
    await runWithExecutedNodeDuckDb(async ({ harness, relationCache }) => {
      foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
        KNOWN_FOUND_LOCATION,
        REMOVED_FOUND_LOCATION,
      ]);
      const rowsSql = makeLocationRowsSqlFromRowTuples([
        KNOWN_ROW_SQL,
        REMOVED_ROW_SQL,
      ]);
      const mediator = await createExecutedLocationMediator(relationCache);
      await _writeCachedDatasetBlob({
        relationCache,
        blob: await harness.writeParquetBlobFromSql(
          `SELECT row_id, city FROM (${rowsSql})`,
        ),
      });
      await mediator.runQuery({
        rawSql: `SELECT row_id FROM "${LOCATED_DATASET_ID}"`,
      });

      await _writeCachedDatasetBlob({
        relationCache,
        blob: await harness.writeParquetBlobFromSql(rowsSql),
      });
      QueryableRelationColumns.markReloadRequired(LOCATED_DATASET_ID);
      const result = await mediator.runQuery({
        rawSql: `SELECT row_id, latitude, longitude, location_match FROM "${LOCATED_DATASET_ID}" ORDER BY row_id`,
      });

      expect(_projectRowTuples(result)).toEqual([
        [1, 4.6097, -74.0817, "address"],
        [2, -12.0464, -77.0428, "placed by hand"],
      ]);
    });
  });

  it("rebuilds the real Node DuckDB joined view after a same-count hand edit without refetching cached bytes", async () => {
    await runWithExecutedNodeDuckDb(async ({ harness, relationCache }) => {
      let currentNow = 1_700_000_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => {
        return currentNow;
      });
      const parquetBlob = await harness.writeParquetBlobFromSql(
        makeLocationRowsSqlFromRowTuples([KNOWN_ROW_SQL]),
      );
      await _writeCachedDatasetBlob({ relationCache, blob: parquetBlob });
      foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([
        KNOWN_FOUND_LOCATION,
      ]);
      const mediator = await createExecutedLocationMediator(relationCache);
      const selectSql = `SELECT row_id, latitude, longitude, location_match FROM "${LOCATED_DATASET_ID}"`;

      const first = await mediator.runQuery({ rawSql: selectSql });
      expect(_projectRowTuples(first)).toEqual([
        [1, 4.6097, -74.0817, "address"],
      ]);

      foundLocationsGetAllByDatasetIdMock.mockResolvedValueOnce([
        _makeManualHandEditLocation(),
      ]);
      currentNow += 7 * 60 * 1000;

      const second = await mediator.runQuery({ rawSql: selectSql });

      expect(_projectRowTuples(second)).toEqual([
        [1, 4.65, -74.05, "placed by hand"],
      ]);
      expect(loadParquetSpy).toHaveBeenCalledTimes(2);
      expect(acquireMock).not.toHaveBeenCalled();
    });
  });

  it("evaluates virtual datasets over located source columns without enabling virtual location settings and keeps TTL semantics", async () => {
    await runWithExecutedNodeDuckDb(async ({ harness, relationCache }) => {
      let currentNow = 1_700_000_000_000;
      vi.spyOn(Date, "now").mockImplementation(() => {
        return currentNow;
      });
      const baseSource = await _prepareVirtualBaseSource(harness);
      const mediator = await createExecutedLocationMediator(relationCache);
      const virtualQuerySql = `SELECT row_id, latitude, longitude, location_match FROM "${VIRTUAL_DATASET_ID}" ORDER BY row_id`;

      const first = await mediator.runQuery({ rawSql: virtualQuerySql });
      expect(_projectRowTuples(first)).toEqual([
        [1, 4.6097, -74.0817, "address"],
        [2, -12.0464, -77.0428, "placed by hand"],
      ]);
      await _assertVirtualDatasetLoadMetadata({
        harness,
        expectedStaleAt: currentNow + BASE_TTL_MS,
      });

      baseSource.switchToBlobV2();
      currentNow += 30_000;
      const beforeExpiry = await mediator.runQuery({ rawSql: virtualQuerySql });
      expect(acquireMock).toHaveBeenCalledTimes(1);
      expect(_projectRowTuples(beforeExpiry)).toEqual([
        [1, 4.6097, -74.0817, "address"],
        [2, -12.0464, -77.0428, "placed by hand"],
      ]);

      currentNow += 31_000;
      const afterExpiry = await mediator.runQuery({ rawSql: virtualQuerySql });
      expect(acquireMock).toHaveBeenCalledTimes(2);
      expect(_projectRowTuples(afterExpiry)).toEqual([
        [1, 4.6097, -74.0817, "address"],
        [3, null, null, null],
      ]);
    });
  });
});
