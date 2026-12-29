/**
 * Integration tests verifying consistent under-lease retirement and
 * `LocationReadScopeError` normalization across warm-hit revoked siblings in
 * `loadRelationBytes`, catalog reads, and concept relation loading.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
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
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import type { User } from "$/models/User/User";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { ConceptRelationPlan } from "@/clients/qetl/QueryMediator/conceptRelation/conceptRelation.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const DATASET_1 = LOCATED_DATASET_ID;
const DATASET_2 = EXTRA_LEASE_DATASET_ID;
const USER_B = "00000000-0000-4000-8000-000000000002" as User.Id;
const CONCEPT_ID = "cccccccc-3333-4333-8333-cccccccccccc" as Concept.Id;

const D2_STREET_ID = "33333333-3333-4333-8333-333333333701" as DatasetColumn.Id;
const D2_CITY_ID = "33333333-3333-4333-8333-333333333702" as DatasetColumn.Id;
const D2_LAT_ID = "33333333-3333-4333-8333-333333333703" as DatasetColumn.Id;
const D2_LON_ID = "33333333-3333-4333-8333-333333333704" as DatasetColumn.Id;
const D2_MATCH_ID = "33333333-3333-4333-8333-333333333705" as DatasetColumn.Id;
const D2_SETTINGS_ID =
  "44444444-4444-4444-8444-444444444702" as DatasetGeocodingBinding.Id;
const D2_FOUND_ID =
  "55555555-5555-4555-8555-555555555709" as GeocodedAddress.Id;

const SELECT_D1_ALL_SQL = `SELECT * FROM "${DATASET_1}"`;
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

async function _seedStorageAll(datasetId: Dataset.Id): Promise<void> {
  await relationCache.write({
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

async function _warmDataset1(): Promise<void> {
  await _seedStorageAll(DATASET_1);
  const warmMediator = await createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async () => {
      return [DATASET_1];
    },
  });
  await warmMediator.runQuery({ rawSql: SELECT_D1_ALL_SQL });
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
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  locationQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator leased scope-guard consistency", () => {
  it("retires a warm hit revoked sibling under the lease while another sibling is loading", async () => {
    await _warmDataset1();
    await _seedStorageAll(DATASET_2);

    const d2LoadStarted = _createDeferred();
    const finishD2Load = _createDeferred<{ locationLoadStatus: "joined" }>();
    const leaseCapture = _captureNextQueryLease();
    loadParquetMock.mockImplementationOnce(
      async (options: { tableName: string }) => {
        d2LoadStarted.resolve();
        const result = await finishD2Load.promise;
        inMemoryTables.add(options.tableName);
        return result;
      },
    );
    const twoDatasetMediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [DATASET_1, DATASET_2];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [DATASET_1, DATASET_2];
      },
    });

    const queryPromise = twoDatasetMediator.runQuery({
      rawSql: MULTI_JOIN_SQL,
    });
    try {
      await d2LoadStarted.promise;
      expect(loadParquetMock).toHaveBeenCalledTimes(1);
      expect(loadParquetMock).toHaveBeenCalledWith(
        expect.objectContaining({ tableName: DATASET_2 }),
      );
      LocationReadScope.revoke(DATASET_1);
      finishD2Load.resolve({ locationLoadStatus: "joined" });

      await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
      expect(
        _getDroppedTablesUnderLease(leaseCapture.getLease()).sort(),
      ).toEqual([DATASET_1, DATASET_2].sort());
      expect(inMemoryTables.has(DATASET_1)).toBe(false);
      expect(inMemoryTables.has(DATASET_2)).toBe(false);
    } finally {
      finishD2Load.resolve({ locationLoadStatus: "joined" });
      await queryPromise.catch(() => {});
    }
  });

  it("retires warm views under the lease when account changes during catalog reads", async () => {
    await _warmDataset1();
    locationQueryClient.clear();

    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [DATASET_1];
      },
    });
    const readStarted = _createDeferred();
    const finishRead = _createDeferred<DatasetColumn.T[]>();
    const leaseCapture = _captureNextQueryLease();
    datasetColumnGetAllMock.mockImplementationOnce(() => {
      readStarted.resolve();
      return finishRead.promise;
    });

    const queryPromise = mediator.runQuery({ rawSql: SELECT_D1_ALL_SQL });
    try {
      await readStarted.promise;
      LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
      finishRead.resolve(makeLocatedColumnsWithNotes(DATASET_1));

      await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
      expect(_getDroppedTablesUnderLease(leaseCapture.getLease())).toEqual([
        DATASET_1,
      ]);
      expect(inMemoryTables.has(DATASET_1)).toBe(false);
      expect(loadParquetMock).not.toHaveBeenCalled();
    } finally {
      finishRead.resolve([]);
      await queryPromise.catch(() => {});
    }
  });

  it("retires warm views and normalizes concept view failure to LocationReadScopeError after account change", async () => {
    await _warmDataset1();

    const conceptPlan: ConceptRelationPlan = {
      ref: { kind: "concept", id: CONCEPT_ID },
      contributingDatasetIds: [DATASET_1],
      spineRows: [{ externalId: "p1", statusName: "Active" }],
      attributeColumns: [
        {
          kind: "dataset_column",
          attributeId: "attr-lat" as ConceptAttribute.Id,
          attributeName: "lat",
          selectColumnName: "latitude",
          datasetId: DATASET_1,
          columnDataType: "double",
          primaryKeyColumnName: "notes",
          valuePickerRuleType: "first",
          valueShape: "single",
        },
      ],
    };
    const conceptMediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [];
      },
      planConceptRelations: async () => {
        return [conceptPlan];
      },
    });

    const viewStarted = _createDeferred();
    const finishView = _createDeferred<{ data: unknown[] }>();
    const leaseCapture = _captureNextQueryLease();
    runRawQueryMock.mockImplementationOnce(() => {
      viewStarted.resolve();
      return finishView.promise;
    });

    const queryPromise = conceptMediator.runQuery({
      rawSql: `SELECT * FROM "concept_${CONCEPT_ID}"`,
    });
    try {
      await viewStarted.promise;
      LocationReadScope.onAuthChange("SIGNED_IN", USER_B);
      finishView.reject(
        new Error(
          `Workspace DuckDB read cannot use invalid table ${DATASET_1}`,
        ),
      );

      await expect(queryPromise).rejects.toBeInstanceOf(LocationReadScopeError);
      expect(_getDroppedTablesUnderLease(leaseCapture.getLease())).toEqual([
        DATASET_1,
      ]);
      expect(inMemoryTables.has(DATASET_1)).toBe(false);
      expect(runRawQueryMock).toHaveBeenCalledTimes(1);
    } finally {
      finishView.resolve({ data: [] });
      await queryPromise.catch(() => {});
    }
  });
});
