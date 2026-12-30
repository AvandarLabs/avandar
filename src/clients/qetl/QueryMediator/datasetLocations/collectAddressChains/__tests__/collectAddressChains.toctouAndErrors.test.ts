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
import {
  createDeferred,
  createStubDuckDbConnection,
  createStubRunQueryForTest,
  makeCollectorColumnsForTest,
  makeCollectorDatasetForTest,
  makeCollisionColumnsForTest,
  makeFiveKeyDistinctAddresses,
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
  ({ getColumnsMock, getBindingMock } = setupCollectorCatalogMocks());
  datasetGetByIdMock.mockResolvedValue(makeCollectorDatasetForTest());
  withConnectionMock.mockImplementation(
    async (cb: (conn: duckdb.AsyncDuckDBConnection) => Promise<unknown>) => {
      return await cb(createStubDuckDbConnection());
    },
  );
  runRawQueryMock.mockResolvedValue({
    data: [
      { column_name: "street" },
      { column_name: "city" },
      { column_name: "notes" },
    ],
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
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();

    const collectPromise = collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    await vi.waitFor(() => {
      expect(getColumnsMock).toHaveBeenCalledTimes(1);
      expect(runnerOptions.getDuckDbLeaseDatasetIds).toHaveBeenCalledTimes(1);
    });

    getColumnsMock.mockResolvedValue(
      makeCollectorColumnsForTest().filter((column) => {
        return column.id !== LOCATED_STREET_COLUMN_ID;
      }),
    );
    await AvaQueryClient.invalidateQueries();
    releaseBlocker.resolve();
    await blocker;

    await expect(collectPromise).rejects.toThrow(
      /physical stored dataset columns/i,
    );
    expect(runQuerySpy).not.toHaveBeenCalled();
    expect(withConnectionMock).not.toHaveBeenCalled();
    expect(readDistinctAddressesMock).not.toHaveBeenCalled();
  });

  it("recomputes needed columns to all when a post-queue alias collision appears before runQuery", async () => {
    const { blocker, releaseBlocker } = await _acquireBlockingLease();
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    getBindingMock.mockResolvedValue(undefined);
    getColumnsMock.mockResolvedValueOnce(
      makeCollisionColumnsForTest().map((column) => {
        return column.originalName === "col_a"
          ? { ...column, name: "col_a" }
          : column;
      }),
    );
    runRawQueryMock.mockResolvedValue({
      data: [
        { column_name: "col_a" },
        { column_name: "col_b" },
        { column_name: "notes" },
      ],
    });

    const collectPromise = collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["col_b"],
        countryName: "United Kingdom",
        onlyMissing: false,
      },
    });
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
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    runQuerySpy.mockImplementationOnce(async () => {
      loadStarted.resolve();
      await finishLoad.promise;
      return { data: [] };
    });
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();

    const collectPromise = collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    await loadStarted.promise;

    getColumnsMock.mockResolvedValue(
      makeCollectorColumnsForTest().filter((column) => {
        return column.id !== LOCATED_STREET_COLUMN_ID;
      }),
    );
    await AvaQueryClient.invalidateQueries();
    finishLoad.resolve();

    await expect(collectPromise).rejects.toThrow(
      /physical stored dataset columns/i,
    );
  });

  it("rejects with zero SQL when an invalidated warm column cache fails to refetch", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const request = {
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: false,
      },
    };
    await collectAddressChains(request);
    vi.clearAllMocks();

    await AvaQueryClient.invalidateQueries();
    getColumnsMock.mockRejectedValueOnce(new Error("column fetch failed"));

    await expect(collectAddressChains(request)).rejects.toThrow(/catalog/i);
    expect(runQuerySpy).not.toHaveBeenCalled();
    expect(withConnectionMock).not.toHaveBeenCalled();
    expect(readDistinctAddressesMock).not.toHaveBeenCalled();
  });

  it("throws WorkspaceRelationsDeniedError and revokes dataset scope when DatasetClient.getById resolves to undefined through real QueryClient", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const ticket = LocationReadScope.capture({
      userId: LOCATED_USER_ID,
      workspaceId: LOCATED_WORKSPACE_ID,
      datasetId: LOCATED_DATASET_ID,
    });
    datasetGetByIdMock.mockResolvedValueOnce(undefined);
    const thrown = await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    }).catch((error: unknown) => {
      return error;
    });

    expect(thrown).toBeInstanceOf(WorkspaceRelationsDeniedError);
    expect(String(thrown)).not.toContain("Query data cannot be undefined");
    expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    expect(runQuerySpy).not.toHaveBeenCalled();
    expect(withConnectionMock).not.toHaveBeenCalled();
    expect(readDistinctAddressesMock).not.toHaveBeenCalled();
  });
});

describe("collectAddressChains DuckDB error sanitization", () => {
  it("passes SANITIZE_RAW_QUERY_ERRORS to readStoredHeaders and redacts raw DuckDB markers from header and load errors", async () => {
    const loggerErrorSpy = vi.spyOn(Logger, "error");
    const loggerWarnSpy = vi.spyOn(Logger, "warn");
    const headerMarker = "SECRET_HEADER_DUCKDB_MARKER_991";
    const loadMarker = "SECRET_LOAD_DUCKDB_MARKER_772";
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const request = {
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    };

    runRawQueryMock.mockRejectedValueOnce(
      new Error(`IO Error near "${headerMarker}"`),
    );
    const headerError = await collectAddressChains(request).catch(
      (error: unknown) => {
        return error;
      },
    );
    expect(headerError).toBeInstanceOf(Error);
    expect(String(headerError)).not.toContain(headerMarker);
    expect((headerError as Error & { cause?: unknown }).cause).toBeUndefined();
    const rawOpts = runRawQueryMock.mock.calls[0]?.[1] as RawQueryOptions;
    expect(rawOpts[SANITIZE_RAW_QUERY_ERRORS]).toBe(true);

    runQuerySpy.mockRejectedValueOnce(
      new Error(`Binder Error near "${loadMarker}"`),
    );
    const loadError = await collectAddressChains(request).catch(
      (error: unknown) => {
        return error;
      },
    );
    expect(loadError).toBeInstanceOf(Error);
    expect(String(loadError)).not.toContain(loadMarker);
    expect((loadError as Error & { cause?: unknown }).cause).toBeUndefined();

    const loggedText = JSON.stringify([
      ...loggerErrorSpy.mock.calls,
      ...loggerWarnSpy.mock.calls,
    ]);
    expect(loggedText).not.toContain(headerMarker);
    expect(loggedText).not.toContain(loadMarker);
  });

  it("preserves scope, membership, and relation denial errors thrown during internal load", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const request = {
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    };

    runQuerySpy.mockRejectedValueOnce(
      new LocationReadScopeError("dataset-epoch-mismatch"),
    );
    await expect(collectAddressChains(request)).rejects.toBeInstanceOf(
      LocationReadScopeError,
    );

    runQuerySpy.mockRejectedValueOnce(
      new WorkspaceMembershipDeniedError({
        code: "not-a-member",
        workspaceId: LOCATED_WORKSPACE_ID,
      }),
    );
    await expect(collectAddressChains(request)).rejects.toBeInstanceOf(
      WorkspaceMembershipDeniedError,
    );

    runQuerySpy.mockRejectedValueOnce(
      new WorkspaceRelationsDeniedError({
        workspaceId: LOCATED_WORKSPACE_ID,
        deniedDatasetIds: [LOCATED_DATASET_ID],
      }),
    );
    await expect(collectAddressChains(request)).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );
  });
});
