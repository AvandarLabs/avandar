import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryMediatorFactory } from "@/clients/qetl/QueryMediator/QueryMediator";

/**
 * The real `QueryMediatorFactory.create` parameters, so the fake tracks its
 * signature.
 */
type QueryMediatorCreateParameters = Parameters<
  typeof QueryMediatorFactory.create
>;

const DASHBOARD_ID = "11111111-1111-4111-8111-111111111111" as Dashboard.Id;
const DATASET_ID = "22222222-2222-4222-8222-222222222222" as Dataset.Id;
const FIRST_REVISION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SECOND_REVISION = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PUBLIC_BUCKET = "published" as const;

type Deferred<Value> = {
  promise: Promise<Value>;
  resolve: (value: Value | PromiseLike<Value>) => void;
};

function _createDeferred<Value>(): Deferred<Value> {
  let resolvePromise: Deferred<Value>["resolve"] = () => {};
  const promise = new Promise<Value>((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise };
}

async function _flushMicrotasks(numRemaining = 20): Promise<void> {
  if (numRemaining === 0) {
    return;
  }
  await Promise.resolve();
  await _flushMicrotasks(numRemaining - 1);
}

const {
  bulkInsertMock,
  createQetlClientMock,
  dropTableViewAndFileMock,
  fetchPublicDatasetToIndexedDBMock,
  getByIdMock,
  hasTableOrViewMock,
  listDatasetIdsForDashboardMock,
  loadParquetMock,
  loggerMock,
} = vi.hoisted(() => {
  const mockedLogger = { appendName: vi.fn(), log: vi.fn() };
  mockedLogger.appendName.mockReturnValue(mockedLogger);

  return {
    bulkInsertMock: vi.fn(),
    createQetlClientMock: vi.fn(),
    dropTableViewAndFileMock: vi.fn(),
    fetchPublicDatasetToIndexedDBMock: vi.fn(),
    getByIdMock: vi.fn(),
    hasTableOrViewMock: vi.fn(),
    listDatasetIdsForDashboardMock: vi.fn(),
    loadParquetMock: vi.fn(),
    loggerMock: mockedLogger,
  };
});

vi.mock("@avandar/clients", () => {
  return {
    createServiceClient: () => {
      return {};
    },
  };
});

// Overlays the real module so only `withLogger` is substituted. A full
// replacement broke as soon as the import graph reached one more export.
vi.mock("@avandar/logger", async (importOriginal) => {
  return {
    ...(await importOriginal<object>()),
    withLogger: (
      _client: object,
      builder: (logger: typeof loggerMock) => object,
    ) => {
      return builder(loggerMock);
    },
  };
});

vi.mock("@avandar/modules", () => {
  return {
    createModule: (_name: string, options: { builder: () => object }) => {
      return options.builder();
    },
  };
});

vi.mock("@avandar/query-hooks", () => {
  return {
    withQueryHooks: (client: object) => {
      return client;
    },
  };
});

// Spreads the real module rather than re-declaring the handful of helpers this
// path happens to use. Those re-declarations were behaviourally identical to
// the originals, so the only thing the hand-rolled version added was a failure
// every time the import graph reached one more export.
vi.mock("@avandar/utils", async (importOriginal) => {
  return { ...(await importOriginal<object>()) };
});

vi.mock("@/clients/qetl/QueryMediator/QueryMediator", () => {
  return { QueryMediatorFactory: { create: createQetlClientMock } };
});

vi.mock(
  "@/clients/datasets/LocalPublicDatasetClient/LocalPublicDatasetClient",
  () => {
    return {
      LocalPublicDatasetClient: {
        bulkInsert: bulkInsertMock,
        fetchPublicDatasetToIndexedDB: fetchPublicDatasetToIndexedDBMock,
        getById: getByIdMock,
      },
    };
  },
);

vi.mock(
  "@/clients/storage/PublicDatasetParquetStorageClient/PublicDatasetParquetStorageClient",
  () => {
    return {
      PublicDatasetParquetStorageClient: {
        listDatasetIdsForDashboard: listDatasetIdsForDashboardMock,
      },
    };
  },
);

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      hasTableOrView: hasTableOrViewMock,
      loadParquet: loadParquetMock,
    },
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  getByIdMock.mockResolvedValue(undefined);
  listDatasetIdsForDashboardMock.mockResolvedValue([DATASET_ID]);
});

type SnapshotState = {
  hasSecondLoadStarted: boolean;
  loadedRevision: string | undefined;
};

function _configureSnapshotStorage(state: SnapshotState): void {
  hasTableOrViewMock.mockImplementation(async () => {
    return state.loadedRevision !== undefined;
  });
  dropTableViewAndFileMock.mockImplementation(async () => {
    state.loadedRevision = undefined;
  });
  const revisionByBlob = new WeakMap<Blob, string>();
  fetchPublicDatasetToIndexedDBMock.mockImplementation(
    async ({ snapshotRevision }: { snapshotRevision: string }) => {
      const parquetData = new Blob();
      revisionByBlob.set(parquetData, snapshotRevision);
      return { parquetData };
    },
  );
  loadParquetMock.mockImplementation(async ({ blob }: { blob: Blob }) => {
    const snapshotRevision = revisionByBlob.get(blob);
    if (snapshotRevision === SECOND_REVISION) {
      state.hasSecondLoadStarted = true;
    }
    state.loadedRevision = snapshotRevision;
  });
}

function _configureCoordinatedQuery(
  executeQuery: () => Promise<unknown>,
): void {
  createQetlClientMock.mockImplementation(
    (
      _name: QueryMediatorCreateParameters[0],
      { state: options }: QueryMediatorCreateParameters[1],
    ) => {
      return {
        runQuery: async ({ rawSql }: { rawSql: string }) => {
          const datasetIds = await options.getQueryDependencies(rawSql);
          const { DatasetDuckDbCoordinator } =
            await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
          const { runCoordinatedDatasetDuckDbOperation } =
            DatasetDuckDbCoordinator;
          return await runCoordinatedDatasetDuckDbOperation({
            datasetIds,
            operation: async (datasetDuckDbLease) => {
              await options.prepareDuckDbDatasets?.({
                datasetIds,
                datasetDuckDbLease,
              });
              return await executeQuery();
            },
          });
        },
      };
    },
  );
}

async function _getPublicSnapshotClients() {
  const [{ LocalPublicDatasetRawDataClient }, { PublicQuerySession }] =
    await Promise.all([
      import("@/clients/datasets/LocalPublicDatasetRawDataClient/LocalPublicDatasetRawDataClient"),
      import("@/clients/qetl/PublicQuerySession/PublicQuerySession"),
    ]);
  return { LocalPublicDatasetRawDataClient, PublicQuerySession };
}

function _loadRevision(
  options: Readonly<{
    client: Awaited<
      ReturnType<typeof _getPublicSnapshotClients>
    >["LocalPublicDatasetRawDataClient"];
    snapshotRevision: string;
  }>,
): ReturnType<
  Awaited<
    ReturnType<typeof _getPublicSnapshotClients>
  >["LocalPublicDatasetRawDataClient"]["loadDatasetsToMemory"]
> {
  return options.client.loadDatasetsToMemory({
    bucket: PUBLIC_BUCKET,
    dashboardId: DASHBOARD_ID,
    datasetIds: [DATASET_ID],
    snapshotRevision: options.snapshotRevision,
  });
}

describe("public snapshot DuckDB coordination", () => {
  it("finishes revision A query before revision B replaces its bare table", async () => {
    vi.resetModules();
    const queryStarted = _createDeferred<void>();
    const queryMayFinish = _createDeferred<void>();
    const state: SnapshotState = {
      hasSecondLoadStarted: false,
      loadedRevision: undefined,
    };
    _configureSnapshotStorage(state);
    _configureCoordinatedQuery(async () => {
      queryStarted.resolve();
      await queryMayFinish.promise;
      return { data: [{ snapshotRevision: state.loadedRevision }] };
    });
    const { LocalPublicDatasetRawDataClient, PublicQuerySession } =
      await _getPublicSnapshotClients();
    await _loadRevision({
      client: LocalPublicDatasetRawDataClient,
      snapshotRevision: FIRST_REVISION,
    });
    const firstRevisionQuery = PublicQuerySession.runQuery({
      rawSql: `select * from "${DATASET_ID}"`,
      dashboardId: DASHBOARD_ID,
      visibility: "public",
      snapshotRevision: FIRST_REVISION,
    });
    await queryStarted.promise;

    const secondRevisionLoad = _loadRevision({
      client: LocalPublicDatasetRawDataClient,
      snapshotRevision: SECOND_REVISION,
    });
    await _flushMicrotasks();

    expect(state.hasSecondLoadStarted).toBe(false);
    queryMayFinish.resolve();
    await expect(firstRevisionQuery).resolves.toEqual({
      data: [{ snapshotRevision: FIRST_REVISION }],
    });

    await secondRevisionLoad;
    expect(state.loadedRevision).toBe(SECOND_REVISION);
  });

  it("reloads revision A after revision B owns the bare table", async () => {
    vi.resetModules();
    const state: SnapshotState = {
      hasSecondLoadStarted: false,
      loadedRevision: undefined,
    };
    const runQueryMock = vi.fn(async () => {
      return { data: [{ snapshotRevision: state.loadedRevision }] };
    });
    _configureSnapshotStorage(state);
    _configureCoordinatedQuery(runQueryMock);
    const { LocalPublicDatasetRawDataClient, PublicQuerySession } =
      await _getPublicSnapshotClients();
    await _loadRevision({
      client: LocalPublicDatasetRawDataClient,
      snapshotRevision: SECOND_REVISION,
    });
    await expect(
      PublicQuerySession.runQuery({
        rawSql: `select * from "${DATASET_ID}"`,
        dashboardId: DASHBOARD_ID,
        visibility: "public",
        snapshotRevision: FIRST_REVISION,
      }),
    ).resolves.toEqual({ data: [{ snapshotRevision: FIRST_REVISION }] });
    expect(runQueryMock).toHaveBeenCalledOnce();
  });
});

it("reads a workspace-published chart's snapshot after a live map reads the same dataset", async () => {
  vi.resetModules();
  const state: SnapshotState = {
    hasSecondLoadStarted: false,
    loadedRevision: undefined,
  };
  _configureSnapshotStorage(state);
  const executeChart = vi.fn(async () => {
    return { data: [{ snapshotRevision: state.loadedRevision }] };
  });
  _configureCoordinatedQuery(executeChart);
  const { LocalPublicDatasetRawDataClient, PublicQuerySession } =
    await _getPublicSnapshotClients();
  const { DatasetDuckDbCoordinator } =
    await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
  await LocalPublicDatasetRawDataClient.loadDatasetsToMemory({
    bucket: "published-private",
    dashboardId: DASHBOARD_ID,
    datasetIds: [DATASET_ID],
    snapshotRevision: FIRST_REVISION,
  });
  const liveMapRows =
    await DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_ID],
      operation: async (datasetDuckDbLease) => {
        await dropTableViewAndFileMock({
          tableOrViewName: DATASET_ID,
          datasetDuckDbLease,
        });
        DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_ID);
        state.loadedRevision = "live map rows";
        return [{ snapshotRevision: state.loadedRevision }];
      },
    });
  expect(liveMapRows).toEqual([{ snapshotRevision: "live map rows" }]);
  await expect(
    PublicQuerySession.runQuery({
      rawSql: `SELECT * FROM "${DATASET_ID}"`,
      dashboardId: DASHBOARD_ID,
      visibility: "workspace",
      snapshotRevision: FIRST_REVISION,
    }),
  ).resolves.toEqual({ data: [{ snapshotRevision: FIRST_REVISION }] });
  expect(executeChart).toHaveBeenCalledOnce();
  expect(fetchPublicDatasetToIndexedDBMock).toHaveBeenLastCalledWith({
    bucket: "published-private",
    dashboardId: DASHBOARD_ID,
    datasetId: DATASET_ID,
    snapshotRevision: FIRST_REVISION,
  });
});
