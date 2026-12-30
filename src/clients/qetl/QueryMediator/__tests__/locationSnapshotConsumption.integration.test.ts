/**
 * Integration tests verifying binding and found-row consumption proofs prevent
 * obsolete location joins from committing, retire stale views under the held
 * DuckDB lease, and retry once (or fail closed on exhaustion) across load,
 * acquire, and final SQL boundaries.
 */

import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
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
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  makeLocatedColumnsWithNotes,
  resetLocatedCoverageTestState,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { loadDatasetLocations } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import { loadRelationBytes } from "@/clients/qetl/QueryMediator/relationLoading/loadRelationBytes";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

type SuspendPhase = "acquire" | "load" | "final-sql";

const DATASET_1 = LOCATED_DATASET_ID;
const SELECT_D1_LAT_SQL = `SELECT "latitude" FROM "${DATASET_1}"`;
const SEVEN_MINUTES_MS = 7 * 60 * 1000;
const REBOUND_SETTINGS = makeLocationSettingsForTest({
  countryCode: "us",
  updatedAt: "2026-12-20T12:00:00.000Z",
});
const SECOND_FOUND_ROW = makeFoundLocationForTest({
  id: "55555555-5555-4555-8555-555555555902" as GeocodedAddress.Id,
  addressKey: "221b baker st",
});

let relationCache: InMemoryRelationCache;
let locationQueryClient: QueryClient;
let inMemoryTables: Set<string>;
let loadedState: string;
let currentNowMs: number;

function _createDeferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function _captureTicket() {
  return LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId: DATASET_1,
  });
}

function _createMediator() {
  return createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async () => {
      return [DATASET_1];
    },
  });
}

async function _publishSameBindingFoundRefresh(
  rows: readonly GeocodedAddress.T[],
): Promise<void> {
  currentNowMs += SEVEN_MINUTES_MS;
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([...rows]);
  await CatalogReads.readFoundLocations(
    _captureTicket(),
    makeLocationSettingsForTest(),
  );
}

async function _publishBindingChange(
  nextBinding: DatasetGeocodingBinding.T | undefined,
): Promise<void> {
  currentNowMs += SEVEN_MINUTES_MS;
  locationSettingsGetByDatasetIdMock.mockResolvedValue(nextBinding);
  await CatalogReads.readGeocodingBinding(_captureTicket());
}

function _suspendNextPhase(phase: SuspendPhase) {
  const stepStarted = _createDeferred();
  const finishStep = _createDeferred();
  if (phase === "acquire") {
    acquireMock.mockImplementationOnce(async () => {
      stepStarted.resolve();
      await finishStep.promise;
      return {
        ref: { kind: "dataset", id: DATASET_1 },
        parquetBlob: ACQUIRED_PARQUET_BLOB,
        sourceVersion: undefined,
        maxAgeMs: undefined,
      };
    });
  } else if (phase === "load") {
    loadParquetMock.mockImplementationOnce(
      async (options: DuckDbLoadParquetOptions) => {
        inMemoryTables.add(options.tableName);
        loadedState = `lookup:${options.locationJoin?.lookupRowCount ?? -1}`;
        stepStarted.resolve();
        await finishStep.promise;
        return { locationLoadStatus: "joined" };
      },
    );
  } else {
    runRawQueryMock.mockImplementationOnce(async () => {
      stepStarted.resolve();
      await finishStep.promise;
      return { data: [{ loadedState }] };
    });
  }
  return { stepStarted, finishStep };
}

function _captureNextQueryLease() {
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

function _expectObsoleteError(error: unknown): void {
  expect(error).toBeInstanceOf(LocationSnapshotObsoleteError);
  expect((error as LocationSnapshotObsoleteError).datasetIds).toEqual([
    DATASET_1,
  ]);
}

function _getDroppedTablesUnderLease(
  lease: DatasetDuckDbLease | undefined,
): string[] {
  return dropTableViewAndFileMock.mock.calls.flatMap((call) => {
    const opts = call[0] as
      | { tableOrViewName?: string; datasetDuckDbLease?: DatasetDuckDbLease }
      | undefined;
    return lease !== undefined &&
      opts?.datasetDuckDbLease === lease &&
      opts.tableOrViewName !== undefined
      ? [opts.tableOrViewName]
      : [];
  });
}

async function _runLoadedParquetMock(options: DuckDbLoadParquetOptions) {
  inMemoryTables.add(options.tableName);
  loadedState =
    options.locationJoin === undefined
      ? "unbound"
      : `lookup:${options.locationJoin.lookupRowCount}`;
  DatasetDuckDbCoordinator.markDatasetDuckDbTableValidForWorkspace(
    options.tableName,
  );
  return {
    locationLoadStatus:
      options.locationJoin === undefined
        ? ("none" as const)
        : ("joined" as const),
  };
}

beforeEach(() => {
  currentNowMs = Date.now();
  vi.spyOn(Date, "now").mockImplementation(() => {
    return currentNowMs;
  });
  inMemoryTables = new Set<string>();
  loadedState = "unloaded";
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
  loadParquetMock.mockImplementation(_runLoadedParquetMock);
  dropTableViewAndFileMock.mockImplementation(
    async (options: { tableOrViewName: string }) => {
      inMemoryTables.delete(options.tableOrViewName);
      loadedState = "dropped";
    },
  );
  runRawQueryMock.mockImplementation(async () => {
    return { data: [{ loadedState }] };
  });
  datasetColumnGetAllMock.mockResolvedValue(
    makeLocatedColumnsWithNotes(DATASET_1),
  );
  locationSettingsGetByDatasetIdMock.mockResolvedValue(
    makeLocationSettingsForTest(),
  );
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
    makeFoundLocationForTest(),
  ]);
  datasetGetAllMock.mockResolvedValue([
    {
      id: DATASET_1,
      name: "located-dataset",
      sourceType: "csv_file",
      workspaceId: LOCATED_WORKSPACE_ID,
    },
  ]);
  csvSourceGetAllMock.mockResolvedValue([{ datasetId: DATASET_1 }]);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  locationQueryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator location snapshot consumption proof enforcement", () => {
  it("does not commit an obsolete join or clear reloadRequired when same-binding found rows refresh to authoritative empty during loadParquet", async () => {
    const ticket = _captureTicket();
    const catalog = await loadDatasetLocations({
      tickets: { [DATASET_1]: ticket },
      columns: makeLocatedColumnsWithNotes(DATASET_1),
    });
    const loadStarted = _createDeferred();
    const finishLoad = _createDeferred<{ locationLoadStatus: "joined" }>();
    loadParquetMock.mockImplementationOnce(() => {
      loadStarted.resolve();
      return finishLoad.promise;
    });

    let activeLease: DatasetDuckDbLease | undefined;
    const workspaceAuth = Object.freeze({
      userId: LOCATED_USER_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
      sessionGeneration: LocationReadScope.getSessionGeneration(),
      workspaceEpoch: LocationReadScope.getWorkspaceEpoch(LOCATED_WORKSPACE_ID),
    });
    const relation = {
      datasetId: DATASET_1,
      columns: ["city", "street"] as const,
      parquetBlob: ACQUIRED_PARQUET_BLOB,
      staleAt: undefined,
    };
    const loadPromise =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_1],
        operation: (datasetDuckDbLease) => {
          activeLease = datasetDuckDbLease;
          return loadRelationBytes({
            columnReplacements: undefined,
            datasetLocations: catalog,
            locationReadScopeTicketsByDatasetId: { [DATASET_1]: ticket },
            workspaceAuthorization: workspaceAuth,
            relations: [relation],
            relationsToStore: [],
            datasetDuckDbLease,
            relationCache,
            principalKey: LOCATED_PRINCIPAL_KEY,
          });
        },
      });
    loadPromise.catch(() => {});
    await loadStarted.promise;
    await _publishSameBindingFoundRefresh([]);
    finishLoad.resolve({ locationLoadStatus: "joined" });

    const thrown = await loadPromise.catch((error: unknown) => {
      return error;
    });
    _expectObsoleteError(thrown);
    expect(_getDroppedTablesUnderLease(activeLease)).toEqual([DATASET_1]);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_1)).toBe(true);
    expect(QueryableRelationColumns.getColumns(DATASET_1)).toBeUndefined();
  });

  it.each([
    ["same-binding-empty", "acquire", "lookup:0"],
    ["same-binding-empty", "final-sql", "lookup:0"],
    ["rebind", "acquire", "lookup:0"],
    ["rebind", "load", "lookup:0"],
    ["unbind", "final-sql", "unbound"],
  ] as const)(
    "retires obsolete views and retries inside the lease when %s happens during %s",
    async (changeKind, phase, expectedState) => {
      const mediator = await _createMediator();
      const leaseCapture = _captureNextQueryLease();
      const { stepStarted, finishStep } = _suspendNextPhase(phase);
      const queryPromise = mediator.runQuery({ rawSql: SELECT_D1_LAT_SQL });
      await stepStarted.promise;
      if (changeKind === "same-binding-empty") {
        await _publishSameBindingFoundRefresh([]);
      } else if (changeKind === "rebind") {
        foundLocationsGetAllByDatasetIdMock.mockResolvedValue([]);
        await _publishBindingChange(REBOUND_SETTINGS);
      } else {
        await _publishBindingChange(undefined);
      }
      finishStep.resolve();
      const result = (await queryPromise) as {
        data: Array<{ loadedState: string }>;
      };
      expect(result.data).toEqual([{ loadedState: expectedState }]);
      if (phase !== "acquire") {
        expect(_getDroppedTablesUnderLease(leaseCapture.getLease())).toEqual([
          DATASET_1,
        ]);
      }
    },
  );

  it("rejects with LocationSnapshotObsoleteError and retires views under the lease when snapshot churn persists across retry exhaustion", async () => {
    const mediator = await _createMediator();
    const leaseCapture = _captureNextQueryLease();
    let loadCalls = 0;
    loadParquetMock.mockImplementation(
      async (options: DuckDbLoadParquetOptions) => {
        loadCalls += 1;
        inMemoryTables.add(options.tableName);
        await _publishSameBindingFoundRefresh(
          loadCalls === 1 ? [] : [SECOND_FOUND_ROW],
        );
        return { locationLoadStatus: "joined" };
      },
    );
    const thrown = await mediator
      .runQuery({ rawSql: SELECT_D1_LAT_SQL })
      .catch((error: unknown) => {
        return error;
      });
    _expectObsoleteError(thrown);
    expect(loadCalls).toBe(2);
    expect(_getDroppedTablesUnderLease(leaseCapture.getLease())).toEqual([
      DATASET_1,
      DATASET_1,
    ]);
    expect(QueryableRelationColumns.isReloadRequired(DATASET_1)).toBe(true);
    expect(runRawQueryMock).not.toHaveBeenCalled();
  });
});
