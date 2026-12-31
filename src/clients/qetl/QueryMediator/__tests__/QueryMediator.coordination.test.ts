/** Tests QETL dataset leases through final DuckDB query execution. */

import { beforeEach, describe, expect, it } from "vitest";
import {
  createDeferred,
  DATASET_ID,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  PRINCIPAL_KEY,
  resetCoordinationMocks,
  runRawQueryMock,
  SECOND_VIRTUAL_DATASET_ID,
  sourceDatasetGetAllMock,
  VIRTUAL_DATASET_ID,
} from "@/clients/qetl/QueryMediator/__tests__/QueryMediator.coordination.fixtures";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Deferred } from "@/clients/qetl/QueryMediator/__tests__/QueryMediator.coordination.fixtures";

let fakeRelationCache = createInMemoryRelationCache();

beforeEach(() => {
  fakeRelationCache = resetCoordinationMocks();
});

async function _assertWriterWaitsForQuery(
  options: Readonly<{
    queryMayFinish: Deferred;
    queryPromise: Promise<unknown>;
    queryStarted: Deferred;
  }>,
): Promise<void> {
  const { DatasetDuckDbCoordinator } =
    await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
  await options.queryStarted.promise;
  let hasWriterStarted = false;
  const writerPromise =
    DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_ID],
      operation: async () => {
        hasWriterStarted = true;
      },
    });
  await Promise.resolve();
  await Promise.resolve();
  expect(hasWriterStarted).toBe(false);
  options.queryMayFinish.resolve();
  await Promise.all([options.queryPromise, writerPromise]);
  expect(hasWriterStarted).toBe(true);
}

function _configureVirtualDependencyMocks(workspaceId: string): void {
  const baseDataset = {
    id: DATASET_ID,
    name: "base",
    sourceType: "csv_file" as const,
    workspaceId,
  };
  const virtualDataset = {
    id: VIRTUAL_DATASET_ID,
    name: "virtual",
    sourceType: "virtual" as const,
    workspaceId,
  };
  datasetGetAllMock
    .mockResolvedValueOnce([virtualDataset])
    .mockResolvedValueOnce([baseDataset]);
  sourceDatasetGetAllMock
    .mockResolvedValueOnce([
      {
        datasetId: VIRTUAL_DATASET_ID,
        rawSql: `SELECT * FROM "${DATASET_ID}"`,
      },
    ])
    .mockResolvedValue([{ datasetId: DATASET_ID }]);
  void fakeRelationCache.write({
    identity: {
      principal: PRINCIPAL_KEY,
      relation: { kind: "dataset", id: DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: new Blob(["cached"]),
    staleAt: undefined,
  });
  getTableOrViewNamesMock.mockResolvedValue([]);
  runRawQueryMock.mockImplementation(async (_sql, options) => {
    return options?.returnType === "parquet"
      ? new Blob(["evaluated"])
      : { data: [] };
  });
}

function _configureVirtualSiblingData(workspaceId: string): void {
  const baseDataset = {
    id: DATASET_ID,
    name: "base",
    sourceType: "csv_file" as const,
    workspaceId,
  };
  const virtualDatasets = [VIRTUAL_DATASET_ID, SECOND_VIRTUAL_DATASET_ID].map(
    (id) => {
      return { id, name: id, sourceType: "virtual" as const, workspaceId };
    },
  );
  datasetGetAllMock
    .mockResolvedValueOnce(virtualDatasets)
    .mockResolvedValue([baseDataset]);
  sourceDatasetGetAllMock
    .mockResolvedValueOnce([
      {
        datasetId: VIRTUAL_DATASET_ID,
        rawSql: `SELECT 'first' FROM "${DATASET_ID}"`,
      },
      {
        datasetId: SECOND_VIRTUAL_DATASET_ID,
        rawSql: `SELECT 'second' FROM "${DATASET_ID}"`,
      },
    ])
    .mockResolvedValue([{ datasetId: DATASET_ID }]);
  void fakeRelationCache.write({
    identity: {
      principal: PRINCIPAL_KEY,
      relation: { kind: "dataset", id: DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns: "all",
    payload: new Blob(["cached"]),
    staleAt: undefined,
  });
  getTableOrViewNamesMock.mockResolvedValue([]);
}

function _configureVirtualSiblingQueries(
  options: Readonly<{
    firstQueryMayFinish: Deferred;
    firstQueryStarted: Deferred;
    state: { hasSecondQueryStarted: boolean };
  }>,
): void {
  runRawQueryMock.mockImplementation(async (rawSql, queryOptions) => {
    if (rawSql.includes("'first'")) {
      options.firstQueryStarted.resolve();
      await options.firstQueryMayFinish.promise;
    }
    if (rawSql.includes("'second'")) {
      options.state.hasSecondQueryStarted = true;
    }
    return queryOptions?.returnType === "parquet"
      ? new Blob(["virtual"])
      : { data: [] };
  });
}

describe("QueryMediator DuckDB coordination", () => {
  it.each([undefined, true])(
    "passes an author's statement diagnostics preference (%s) to the final query",
    async (includeStatementDiagnostics) => {
      runRawQueryMock.mockResolvedValue({ data: [{ value: "answer" }] });
      const { QueryMediatorFactory } =
        await import("@/clients/qetl/QueryMediator/QueryMediator");
      const qetlClient = QueryMediatorFactory.create("QueryMediator", {
        state: {
          getQueryDependencies: async () => {
            return [];
          },
          relationCache: fakeRelationCache,
          principalKey: PRINCIPAL_KEY,
        },
      });
      await expect(
        qetlClient.runQuery({
          rawSql: "SELECT 1",
          includeStatementDiagnostics,
        }),
      ).resolves.toMatchObject({ data: [{ value: "answer" }] });
      expect(
        runRawQueryMock.mock.lastCall?.[1].includeStatementDiagnostics,
      ).toBe(includeStatementDiagnostics);
    },
    15_000,
  );

  it("finishes a dataset query before a later writer can replace its table", async () => {
    const queryStarted = createDeferred();
    const queryMayFinish = createDeferred();
    runRawQueryMock.mockImplementation(async () => {
      queryStarted.resolve();
      await queryMayFinish.promise;
      return { data: [{ value: "workspace" }] };
    });
    const { QueryMediatorFactory } =
      await import("@/clients/qetl/QueryMediator/QueryMediator");
    const qetlClient = QueryMediatorFactory.create("QueryMediator", {
      state: {
        getQueryDependencies: async () => {
          return [DATASET_ID];
        },
        relationCache: fakeRelationCache,
        principalKey: PRINCIPAL_KEY,
      },
    });

    const queryPromise = qetlClient.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
    });
    await _assertWriterWaitsForQuery({
      queryPromise,
      queryStarted,
      queryMayFinish,
    });
  });

  it("reuses an outer lease while materializing a virtual dependency", async () => {
    const workspaceId = "11111111-1111-4111-8111-111111111111";
    _configureVirtualDependencyMocks(workspaceId);
    const { QueryMediatorFactory } =
      await import("@/clients/qetl/QueryMediator/QueryMediator");
    const qetlClient = QueryMediatorFactory.create("QueryMediator", {
      state: {
        getQueryDependencies: async (rawSql) => {
          return rawSql.includes(VIRTUAL_DATASET_ID)
            ? [VIRTUAL_DATASET_ID]
            : [DATASET_ID];
        },
        getDuckDbLeaseDatasetIds: async () => {
          return [VIRTUAL_DATASET_ID, DATASET_ID];
        },
        relationCache: fakeRelationCache,
        principalKey: PRINCIPAL_KEY,
      },
    });
    const completedBeforeTimeout = await Promise.race([
      qetlClient
        .runQuery({
          rawSql: `SELECT * FROM "${VIRTUAL_DATASET_ID}"`,
        })
        .then(() => {
          return true;
        }),
      new Promise<false>((resolve) => {
        setTimeout(() => {
          resolve(false);
        }, 100);
      }),
    ]);

    expect(completedBeforeTimeout).toBe(true);
  });

  it("serializes virtual siblings that materialize a shared base", async () => {
    const firstQueryStarted = createDeferred();
    const firstQueryMayFinish = createDeferred();
    const queryState = { hasSecondQueryStarted: false };
    const workspaceId = "11111111-1111-4111-8111-111111111111";
    _configureVirtualSiblingData(workspaceId);
    _configureVirtualSiblingQueries({
      firstQueryStarted,
      firstQueryMayFinish,
      state: queryState,
    });
    const { QueryMediatorFactory } =
      await import("@/clients/qetl/QueryMediator/QueryMediator");
    const qetlClient = QueryMediatorFactory.create("QueryMediator", {
      state: {
        getQueryDependencies: async (rawSql) => {
          return rawSql.includes(VIRTUAL_DATASET_ID)
            ? [VIRTUAL_DATASET_ID, SECOND_VIRTUAL_DATASET_ID]
            : [DATASET_ID];
        },
        getDuckDbLeaseDatasetIds: async () => {
          return [VIRTUAL_DATASET_ID, SECOND_VIRTUAL_DATASET_ID, DATASET_ID];
        },
        relationCache: fakeRelationCache,
        principalKey: PRINCIPAL_KEY,
      },
    });
    const queryPromise = qetlClient.runQuery({
      rawSql: `SELECT * FROM "${VIRTUAL_DATASET_ID}" JOIN "${SECOND_VIRTUAL_DATASET_ID}" ON true`,
    });
    await firstQueryStarted.promise;
    await Promise.resolve();
    await Promise.resolve();
    const didSecondStartWhileFirstWasDeferred =
      queryState.hasSecondQueryStarted;
    firstQueryMayFinish.resolve();
    await queryPromise;

    expect(didSecondStartWhileFirstWasDeferred).toBe(false);
  });
});
