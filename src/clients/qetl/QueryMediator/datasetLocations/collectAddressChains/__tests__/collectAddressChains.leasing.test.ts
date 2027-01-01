/**
 * Unit tests for `collectAddressChains` DuckDB lease expansion, single-lock
 * execution, internal SQL, alias collision fallback, physical header checks,
 * insufficient lease rejection, and concurrent replacement blocking.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { LOCATED_DATASET_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  createDeferred,
  createStubDuckDbConnection,
  createStubRunQueryForTest,
  makeCollectorDatasetForTest,
  makeCollisionColumnsForTest,
  makeFiveKeyDistinctAddresses,
  makeWorkspaceRunnerOptionsForTest,
  OTHER_DATASET_ID,
  resetCollectorTestState,
  setupCollectorCatalogMocks,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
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

describe("collectAddressChains leasing, headers, and alias collisions", () => {
  it("expands lease IDs with target guaranteed, reuses one lease across runQuery and distinct read, and uses internal SQL", async () => {
    const coordSpy = vi.spyOn(
      DatasetDuckDbCoordinator,
      "runCoordinatedDatasetDuckDbOperation",
    );
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest({
      overrides: {
        getDuckDbLeaseDatasetIds: vi.fn(async () => {
          return [OTHER_DATASET_ID];
        }),
      },
    });

    await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["street", "city"],
        countryName: "United Kingdom",
        onlyMissing: true,
      },
    });

    expect(coordSpy).toHaveBeenCalledTimes(1);
    const leasedIds = coordSpy.mock.calls[0]?.[0]?.datasetIds ?? [];
    expect(leasedIds).toContain(OTHER_DATASET_ID);
    expect(leasedIds).toContain(LOCATED_DATASET_ID);
    const runQueryArg = runQuerySpy.mock.calls[0]?.[0] as RunQetlQueryOptions;
    expect(runQueryArg.rawSql).toBe(
      `SELECT 1 FROM "${LOCATED_DATASET_ID}" LIMIT 0`,
    );
    expect(runQueryArg.neededColumnsByDatasetId).toEqual({
      [LOCATED_DATASET_ID]: ["street", "city"],
    });
    const distinctArg = readDistinctAddressesMock.mock.calls[0]?.[0] as {
      tableName: string;
      addressColumnOriginalNames: readonly string[];
      datasetDuckDbLease: DatasetDuckDbLease;
    };
    expect(distinctArg.datasetDuckDbLease).toBe(runQueryArg.datasetDuckDbLease);
    expect(distinctArg.tableName).toBe(LOCATED_DATASET_ID);
    expect(distinctArg.addressColumnOriginalNames).toEqual(["street", "city"]);
  });

  it("requests all columns when a stored address name collides with another column alias", async () => {
    getColumnsMock.mockResolvedValue(makeCollisionColumnsForTest());
    getBindingMock.mockResolvedValue(undefined);
    runRawQueryMock.mockResolvedValue({
      data: [
        { column_name: "col_a" },
        { column_name: "col_b" },
        { column_name: "notes" },
      ],
    });
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();

    await collectAddressChains({
      runnerOptions,
      runQuery,
      collectOptions: {
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["col_b"],
        countryName: "United Kingdom",
        onlyMissing: false,
      },
    });

    const runQueryArg = runQuerySpy.mock.calls[0]?.[0] as RunQetlQueryOptions;
    expect(runQueryArg.neededColumnsByDatasetId).toEqual({
      [LOCATED_DATASET_ID]: "all",
    });
  });

  it("rejects an insufficient lease or missing physical headers before running distinct SQL", async () => {
    const { runQuery, runQuerySpy } = createStubRunQueryForTest();
    const runnerOptions = makeWorkspaceRunnerOptionsForTest();

    const insufficientLease = createPartialDoubleForTest<DatasetDuckDbLease>({
      datasetIds: new Set<string>([OTHER_DATASET_ID]),
    });
    const coordSpy = vi
      .spyOn(DatasetDuckDbCoordinator, "runCoordinatedDatasetDuckDbOperation")
      .mockImplementationOnce(async ({ operation }) => {
        return await operation(insufficientLease);
      });

    await expect(
      collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: {
          datasetId: LOCATED_DATASET_ID,
          addressColumnOriginalNames: ["street", "city"],
          countryName: "United Kingdom",
          onlyMissing: true,
        },
      }),
    ).rejects.toThrow(/insufficient dataset lease/i);
    expect(runQuerySpy).not.toHaveBeenCalled();
    expect(readDistinctAddressesMock).not.toHaveBeenCalled();
    coordSpy.mockRestore();

    runRawQueryMock.mockResolvedValueOnce({
      data: [{ column_name: "city" }, { column_name: "notes" }],
    });
    await expect(
      collectAddressChains({
        runnerOptions,
        runQuery,
        collectOptions: {
          datasetId: LOCATED_DATASET_ID,
          addressColumnOriginalNames: ["street", "city"],
          countryName: "United Kingdom",
          onlyMissing: true,
        },
      }),
    ).rejects.toThrow(/missing from the stored dataset file/i);
    expect(readDistinctAddressesMock).not.toHaveBeenCalled();
  });

  it("blocks concurrent replacement while active and releases the lease on rejection", async () => {
    const readStarted = createDeferred();
    const finishRead = createDeferred<never>();
    readDistinctAddressesMock.mockImplementationOnce(() => {
      readStarted.resolve();
      return finishRead.promise;
    });
    const { runQuery } = createStubRunQueryForTest();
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
    await readStarted.promise;

    let replacementStarted = false;
    const replacementPromise =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [LOCATED_DATASET_ID],
        operation: async () => {
          replacementStarted = true;
        },
      });
    await Promise.resolve();
    await Promise.resolve();
    expect(replacementStarted).toBe(false);

    finishRead.reject(new Error("distinct read failed"));
    await expect(collectPromise).rejects.toThrow(/distinct read failed/i);
    await replacementPromise;
    expect(replacementStarted).toBe(true);
  });
});
