/**
 * Unit tests for `collectAddressChains` unread snapshot refusal, recovery,
 * post-queue access rechecks, mid-flight deletion, and account-switch aborts
 * under deferred promises.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import {
  LOCATED_DATASET_ID,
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
  makeCollectorDatasetForTest,
  makeFiveKeyDistinctAddresses,
  makeLocationSettingsForTest,
  makeWorkspaceRunnerOptionsForTest,
  OTHER_USER_ID,
  resetCollectorTestState,
  setupCollectorCatalogMocks,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { CollectorCatalogMocks } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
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

describe("collectAddressChains snapshot trust, recovery, deletion, and deferred failures", () => {
  it("rejects unread settings, unread columns, and unread attempts even for onlyMissing false, then recovers", async () => {
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();
    const baseCall = {
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: false,
      },
    };

    getColumnsMock.mockRejectedValueOnce(new Error("columns unavailable"));
    await expect(collectAddressChains(baseCall)).rejects.toThrow(/catalog/i);

    getBindingMock.mockRejectedValueOnce(new Error("settings unavailable"));
    await expect(collectAddressChains(baseCall)).rejects.toThrow(
      /location settings/i,
    );

    getFoundMock.mockRejectedValueOnce(new Error("found unavailable"));
    await expect(collectAddressChains(baseCall)).rejects.toThrow(
      /found locations/i,
    );

    const foundStarted = createDeferred();
    const foundDeferred = createDeferred<GeocodedAddress.T[]>();
    getFoundMock.mockImplementationOnce(() => {
      foundStarted.resolve();
      return foundDeferred.promise;
    });
    const deferredFailure = collectAddressChains(baseCall);
    await foundStarted.promise;
    foundDeferred.reject(new Error("deferred found failure"));
    await expect(deferredFailure).rejects.toThrow(/found locations/i);

    const recovered = await collectAddressChains(baseCall);
    expect(recovered.rowCount).toBe(11);
    expect(recovered.missingAddressCount).toBe(2);
    expect(recovered.distinctAddressCount).toBe(5);
  });

  it("rechecks access after queuing and rejects when dataset access is revoked while queued", async () => {
    const blockerHeld = createDeferred();
    const releaseBlocker = createDeferred();
    const blocker =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [LOCATED_DATASET_ID],
        operation: async () => {
          blockerHeld.resolve();
          await releaseBlocker.promise;
        },
      });
    await blockerHeld.promise;

    let accessChecks = 0;
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest({
      overrides: {
        assertQueryDependencies: vi.fn(async (ids: readonly Dataset.Id[]) => {
          accessChecks += 1;
          if (accessChecks > 1) {
            throw new WorkspaceRelationsDeniedError({
              workspaceId: LOCATED_WORKSPACE_ID,
              deniedDatasetIds: [LOCATED_DATASET_ID],
            });
          }
          return [...ids];
        }),
      },
    });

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
    await Promise.resolve();
    await Promise.resolve();
    releaseBlocker.resolve();
    await blocker;

    await expect(collectPromise).rejects.toBeInstanceOf(
      WorkspaceRelationsDeniedError,
    );
    expect(runQuerySpy).not.toHaveBeenCalled();
    expect(readDistinctAddressesMock).not.toHaveBeenCalled();
  });

  it("rejects when settings are deleted or the account switches mid-flight under deferred promises", async () => {
    const readStarted = createDeferred();
    const finishRead = createDeferred<
      ReturnType<typeof makeFiveKeyDistinctAddresses>
    >();
    readDistinctAddressesMock.mockImplementationOnce(() => {
      readStarted.resolve();
      return finishRead.promise;
    });
    const { runQuery } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();

    const deletionPromise = collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    await readStarted.promise;
    getBindingMock.mockResolvedValueOnce(undefined);
    await AvaQueryClient.invalidateQueries();
    finishRead.resolve(makeFiveKeyDistinctAddresses());

    await expect(deletionPromise).rejects.toThrow(/settings changed/i);

    const switchStarted = createDeferred();
    const finishSwitchRead = createDeferred<
      ReturnType<typeof makeFiveKeyDistinctAddresses>
    >();
    getBindingMock.mockResolvedValue(makeLocationSettingsForTest());
    readDistinctAddressesMock.mockImplementationOnce(() => {
      switchStarted.resolve();
      return finishSwitchRead.promise;
    });

    const switchPromise = collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });
    await switchStarted.promise;
    LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    finishSwitchRead.resolve(makeFiveKeyDistinctAddresses());

    await expect(switchPromise).rejects.toBeInstanceOf(LocationReadScopeError);
  });
});
