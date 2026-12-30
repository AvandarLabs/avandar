/**
 * Regression tests for `collectAddressChains` lease-queue and mid-query
 * catalog TOCTOU re-validation, strict invalidated-column failure, and raw
 * DuckDB error sanitization during load and stored-header reads.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { SANITIZE_RAW_QUERY_ERRORS } from "@/clients/DuckDbClient/duckDbClientOperations";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_DATASET_ID,
  LOCATED_STREET_COLUMN_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import {
  createDeferred,
  createStubDuckDbConnection,
  createStubRunQueryForTest,
  installTimedCollectorQueryClient,
  makeCollectorColumnsForTest,
  makeCollectorDatasetForTest,
  makeCollisionColumnsForTest,
  makeFiveKeyDistinctAddresses,
  makeLocationSettingsForTest,
  makeWorkspaceRunnerOptionsForTest,
  resetCollectorTestState,
  setupCollectorCatalogMocks,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { Logger } from "@/utils/Logger";
import type { RawQueryOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { CollectorCatalogMocks } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import type { RunQetlQueryOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type * as duckdb from "@duckdb/duckdb-wasm";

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

const DEFAULT_COLS = ["street", "city"] as const;

function _makeRequest(
  overrides: Readonly<{
    addressColumnOriginalNames?: readonly string[];
    onlyMissing?: boolean;
  }> = {},
) {
  const { runQuery, runQuerySpy } = createStubRunQueryForTest();
  const runnerOptions = makeWorkspaceRunnerOptionsForTest();
  const request = {
    runnerOptions,
    runQuery,
    collectOptions: {
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames:
        overrides.addressColumnOriginalNames ?? DEFAULT_COLS,
      countryName: "United Kingdom",
      onlyMissing: overrides.onlyMissing ?? true,
    },
  };
  return { request, runnerOptions, runQuery, runQuerySpy };
}

function _catchError(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

function _captureTicket() {
  return LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId: LOCATED_DATASET_ID,
  });
}

function _expectZeroDuckDbCalls(runQuerySpy: ReturnType<typeof vi.fn>): void {
  expect(runQuerySpy).not.toHaveBeenCalled();
  expect(withConnectionMock).not.toHaveBeenCalled();
  expect(readDistinctAddressesMock).not.toHaveBeenCalled();
}

async function _acquireBlockingLease() {
  const blockerHeld = createDeferred();
  const releaseBlocker = createDeferred();
  const blocker = DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation(
    {
      datasetIds: [LOCATED_DATASET_ID],
      operation: async () => {
        blockerHeld.resolve();
        await releaseBlocker.promise;
      },
    },
  );
  await blockerHeld.promise;
  return { blocker, releaseBlocker };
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
    data: ["street", "city", "notes"].map((name) => {
      return { column_name: name };
    }),
  });
  readDistinctAddressesMock.mockResolvedValue(makeFiveKeyDistinctAddresses());
});

afterEach(() => {
  vi.restoreAllMocks();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("collectAddressChains post-queue and mid-query catalog TOCTOU", () => {
  it("fails closed with zero distinct SQL when an input column is deleted while queued behind a lease", async () => {
    const { blocker, releaseBlocker } = await _acquireBlockingLease();
    const { request, runnerOptions, runQuerySpy } = _makeRequest();
    const collectPromise = collectAddressChains(request);
    await vi.waitFor(() => {
      expect(getColumnsMock).toHaveBeenCalledTimes(1);
      expect(runnerOptions.getDuckDbLeaseDatasetIds).toHaveBeenCalledTimes(1);
    });
    getColumnsMock.mockResolvedValue(
      makeCollectorColumnsForTest().filter((col) => {
        return col.id !== LOCATED_STREET_COLUMN_ID;
      }),
    );
    await AvaQueryClient.invalidateQueries();
    releaseBlocker.resolve();
    await blocker;
    await expect(collectPromise).rejects.toThrow(
      /physical stored dataset columns/i,
    );
    _expectZeroDuckDbCalls(runQuerySpy);
  });

  it("recomputes needed columns to all when a post-queue alias collision appears before runQuery", async () => {
    const { blocker, releaseBlocker } = await _acquireBlockingLease();
    const { request, runnerOptions, runQuerySpy } = _makeRequest({
      addressColumnOriginalNames: ["col_b"],
      onlyMissing: false,
    });
    getBindingMock.mockResolvedValue(undefined);
    getColumnsMock.mockResolvedValueOnce(
      makeCollisionColumnsForTest().map((col) => {
        return col.originalName === "col_a" ? { ...col, name: "col_a" } : col;
      }),
    );
    runRawQueryMock.mockResolvedValue({
      data: ["col_a", "col_b", "notes"].map((name) => {
        return { column_name: name };
      }),
    });
    const collectPromise = collectAddressChains(request);
    await vi.waitFor(() => {
      expect(runnerOptions.getDuckDbLeaseDatasetIds).toHaveBeenCalledTimes(1);
    });
    getColumnsMock.mockResolvedValue(makeCollisionColumnsForTest());
    await AvaQueryClient.invalidateQueries();
    releaseBlocker.resolve();
    await blocker;
    await collectPromise;
    const runQueryArg = runQuerySpy.mock.calls[0]?.[0] as RunQetlQueryOptions;
    expect(runQueryArg.neededColumnsByDatasetId).toEqual({
      [LOCATED_DATASET_ID]: "all",
    });
  });

  it("rejects before returning when an input column is deleted while runQuery is in flight", async () => {
    const loadStarted = createDeferred();
    const finishLoad = createDeferred();
    const { request, runQuerySpy } = _makeRequest();
    runQuerySpy.mockImplementationOnce(async () => {
      loadStarted.resolve();
      await finishLoad.promise;
      return { data: [] };
    });
    const collectPromise = collectAddressChains(request);
    await loadStarted.promise;
    getColumnsMock.mockResolvedValue(
      makeCollectorColumnsForTest().filter((col) => {
        return col.id !== LOCATED_STREET_COLUMN_ID;
      }),
    );
    await AvaQueryClient.invalidateQueries();
    finishLoad.resolve();
    await expect(collectPromise).rejects.toThrow(
      /physical stored dataset columns/i,
    );
  });

  it("rejects with zero SQL when an invalidated warm column cache fails to refetch", async () => {
    const { request, runQuerySpy } = _makeRequest({ onlyMissing: false });
    await collectAddressChains(request);
    vi.clearAllMocks();

    await AvaQueryClient.invalidateQueries();
    getColumnsMock.mockRejectedValueOnce(new Error("column fetch failed"));

    await expect(collectAddressChains(request)).rejects.toThrow(/catalog/i);
    _expectZeroDuckDbCalls(runQuerySpy);
  });

  it("throws WorkspaceRelationsDeniedError and revokes dataset scope when DatasetClient.getById resolves to undefined through real QueryClient", async () => {
    const { request, runQuerySpy } = _makeRequest();
    const ticket = _captureTicket();
    datasetGetByIdMock.mockResolvedValueOnce(undefined);
    const thrown = await _catchError(collectAddressChains(request));

    expect(thrown).toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(String(thrown)).not.toContain("Query data cannot be undefined");
    expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    _expectZeroDuckDbCalls(runQuerySpy);
  });

  it.each(["same-binding-empty-found", "rebound-settings"] as const)(
    "rejects when %s occurs between readFoundLocations and final collection return",
    async (mutationKind) => {
      let nowMs = Date.now();
      vi.spyOn(Date, "now").mockImplementation(() => {
        return nowMs;
      });
      const timedClient = installTimedCollectorQueryClient();
      const { request } = _makeRequest();
      let foundReturned = false;
      const finalStarted = createDeferred();
      const finishFinal = createDeferred();
      const origFound = getFoundMock.getMockImplementation()!;
      getFoundMock.mockImplementationOnce(async (params) => {
        const rows = await origFound(params);
        foundReturned = true;
        return rows;
      });
      const origReadCols = CatalogReads.readDatasetColumns;
      vi.spyOn(CatalogReads, "readDatasetColumns").mockImplementation(
        async (ids, opts) => {
          if (foundReturned) {
            finalStarted.resolve();
            await finishFinal.promise;
          }
          return await origReadCols(ids, opts);
        },
      );
      const collectPromise = collectAddressChains(request);
      collectPromise.catch(() => {});
      await finalStarted.promise;
      nowMs += 7 * 60 * 1000;
      const ticket = _captureTicket();
      if (mutationKind === "same-binding-empty-found") {
        getFoundMock.mockResolvedValueOnce([]);
        const refreshed = await CatalogReads.readFoundLocations(
          ticket,
          makeLocationSettingsForTest(),
        );
        expect(refreshed).toEqual([]);
        expect(getFoundMock).toHaveBeenCalledTimes(2);
      } else {
        getBindingMock.mockResolvedValue(
          makeLocationSettingsForTest({
            countryCode: "us",
            updatedAt: "2026-12-20T12:00:00.000Z",
          }),
        );
        await CatalogReads.readGeocodingBinding(ticket);
      }
      finishFinal.resolve();
      await expect(collectPromise).rejects.toThrow(
        "Location settings changed while collecting addresses",
      );
      timedClient.clear();
    },
  );
});

describe("collectAddressChains DuckDB error sanitization", () => {
  it("passes SANITIZE_RAW_QUERY_ERRORS to readStoredHeaders and redacts raw DuckDB markers from header and load errors", async () => {
    const loggerErrorSpy = vi.spyOn(Logger, "error");
    const loggerWarnSpy = vi.spyOn(Logger, "warn");
    const headerMarker = "SECRET_HEADER_DUCKDB_MARKER_991";
    const loadMarker = "SECRET_LOAD_DUCKDB_MARKER_772";
    const { request, runQuerySpy } = _makeRequest();
    runRawQueryMock.mockRejectedValueOnce(new Error(`IO "${headerMarker}"`));
    const headerErr = await _catchError(collectAddressChains(request));
    expect(headerErr).toBeInstanceOf(Error);
    expect(String(headerErr)).not.toContain(headerMarker);
    expect((headerErr as Error & { cause?: unknown }).cause).toBeUndefined();
    const rawOpts = runRawQueryMock.mock.calls[0]?.[1] as RawQueryOptions;
    expect(rawOpts[SANITIZE_RAW_QUERY_ERRORS]).toBe(true);
    runQuerySpy.mockRejectedValueOnce(new Error(`Binder "${loadMarker}"`));
    const loadErr = await _catchError(collectAddressChains(request));
    expect(loadErr).toBeInstanceOf(Error);
    expect(String(loadErr)).not.toContain(loadMarker);
    expect((loadErr as Error & { cause?: unknown }).cause).toBeUndefined();
    const logged = JSON.stringify([
      ...loggerErrorSpy.mock.calls,
      ...loggerWarnSpy.mock.calls,
    ]);
    expect(logged).not.toContain(headerMarker);
    expect(logged).not.toContain(loadMarker);
  });

  it("preserves scope, membership, and relation denial errors thrown during internal load", async () => {
    const { request, runQuerySpy } = _makeRequest();
    const cases = [
      [
        new LocationReadScopeError("dataset-epoch-mismatch"),
        LocationReadScopeError,
      ],
      [
        new WorkspaceMembershipDeniedError({
          code: "not-a-member",
          workspaceId: LOCATED_WORKSPACE_ID,
        }),
        WorkspaceMembershipDeniedError,
      ],
      [
        new WorkspaceRelationsDeniedError({
          workspaceId: LOCATED_WORKSPACE_ID,
          deniedDatasetIds: [LOCATED_DATASET_ID],
        }),
        WorkspaceRelationsDeniedError,
      ],
    ] as const;
    for (const [error, ErrorCtor] of cases) {
      runQuerySpy.mockRejectedValueOnce(error);
      await expect(collectAddressChains(request)).rejects.toBeInstanceOf(
        ErrorCtor,
      );
    }
    runQuerySpy.mockRejectedValueOnce(
      new LocationSnapshotObsoleteError([LOCATED_DATASET_ID]),
    );
    await expect(collectAddressChains(request)).rejects.toThrow(
      "Location settings changed while collecting addresses",
    );
  });
});
