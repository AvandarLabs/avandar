import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  configureRevisionRace,
  createDeferred,
  DASHBOARD_A_ID,
  DATASET_ID,
  dropTableViewAndFileMock,
  fetchPublicDatasetToIndexedDBMock,
  FIRST_REVISION,
  flushMicrotasks,
  getByIdMock,
  getRawDataClient,
  loadParquetMock,
  loadRevision,
  PRIVATE_BUCKET,
  PUBLIC_BUCKET,
  SECOND_REVISION,
  setUpRawDataMocks,
  tearDownRawDataMocks,
} from "@/clients/datasets/LocalPublicDatasetRawDataClient/__tests__/LocalPublicDatasetRawDataClient.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Deferred } from "@/clients/datasets/LocalPublicDatasetRawDataClient/__tests__/LocalPublicDatasetRawDataClient.fixtures";
import type { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";

const DATASET_B_ID = "44444444-4444-4444-8444-444444444444" as Dataset.Id;

function _startSnapshotPair(
  options: Readonly<{
    client: Awaited<
      ReturnType<typeof getRawDataClient>
    >["LocalPublicDatasetRawDataClient"];
    coordinator: typeof DatasetDuckDbCoordinator;
    executeSql: () => void;
  }>,
): Promise<{ ok: true } | { ok: false; error: unknown }> {
  return options.coordinator
    .runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_ID, DATASET_B_ID],
      operation: async (datasetDuckDbLease) => {
        await options.client.loadDatasetsToMemory({
          bucket: PRIVATE_BUCKET,
          dashboardId: DASHBOARD_A_ID,
          datasetIds: [DATASET_ID, DATASET_B_ID],
          snapshotRevision: FIRST_REVISION,
          datasetDuckDbLease,
        });
        options.executeSql();
      },
    })
    .then(
      () => {
        return { ok: true };
      },
      (error: unknown) => {
        return { ok: false, error };
      },
    );
}

function _setUpPendingSnapshot({
  events,
  deferredB,
}: Readonly<{
  events: string[];
  deferredB: Deferred<{ parquetData: Blob }>;
}>): void {
  getByIdMock.mockResolvedValue(undefined);
  fetchPublicDatasetToIndexedDBMock.mockImplementation(
    async ({ datasetId }: { datasetId: Dataset.Id }) => {
      if (datasetId === DATASET_ID) {
        throw new Error("snapshot A failed");
      }
      return await deferredB.promise;
    },
  );
  loadParquetMock.mockImplementation(
    async ({ tableName }: { tableName: string }) => {
      events.push(`load:${tableName}`);
    },
  );
}

beforeEach(() => {
  setUpRawDataMocks();
});

afterEach(() => {
  tearDownRawDataMocks();
});

it("holds the dataset lease until every in-flight snapshot load settles after another dataset fails", async () => {
  const deferredB = createDeferred<{ parquetData: Blob }>();
  const events: string[] = [];
  const executeSqlMock = vi.fn();
  _setUpPendingSnapshot({ events, deferredB });
  const { LocalPublicDatasetRawDataClient } = await getRawDataClient();
  const { DatasetDuckDbCoordinator } =
    await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
  const chart = _startSnapshotPair({
    client: LocalPublicDatasetRawDataClient,
    coordinator: DatasetDuckDbCoordinator,
    executeSql: executeSqlMock,
  });
  await flushMicrotasks();
  const live = DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
    datasetIds: [DATASET_B_ID],
    operation: async () => {
      events.push("live:B");
      return "live";
    },
  });
  await flushMicrotasks();
  expect(events).toEqual([]);
  deferredB.resolve({ parquetData: new Blob(["snapshot B"]) });
  expect(await chart).toEqual({
    ok: false,
    error: expect.objectContaining({
      message: expect.stringMatching(/snapshot A failed/),
    }),
  });
  expect(executeSqlMock).not.toHaveBeenCalled();
  expect(await live).toBe("live");
  expect(events).toEqual([`load:${DATASET_B_ID}`, "live:B"]);
});

describe("LocalPublicDatasetRawDataClient load failures", () => {
  it("removes a partially created table when a public load fails", async () => {
    const loadError = new Error("load failed after creating the view");
    loadParquetMock.mockRejectedValue(loadError);
    const { LocalPublicDatasetRawDataClient } = await getRawDataClient();

    await expect(
      LocalPublicDatasetRawDataClient.loadDatasetsToMemory({
        bucket: PUBLIC_BUCKET,
        dashboardId: DASHBOARD_A_ID,
        datasetIds: [DATASET_ID],
        snapshotRevision: FIRST_REVISION,
      }),
    ).rejects.toBe(loadError);

    expect(dropTableViewAndFileMock).toHaveBeenCalledWith({
      tableOrViewName: DATASET_ID,
      datasetDuckDbLease: expect.any(Object),
    });
  });

  it("poisons a partial table when compensating cleanup also fails", async () => {
    const loadError = new Error("load failed after creating the view");
    loadParquetMock.mockRejectedValue(loadError);
    dropTableViewAndFileMock.mockRejectedValue(new Error("drop failed"));
    const { LocalPublicDatasetRawDataClient } = await getRawDataClient();

    await expect(
      LocalPublicDatasetRawDataClient.loadDatasetsToMemory({
        bucket: PUBLIC_BUCKET,
        dashboardId: DASHBOARD_A_ID,
        datasetIds: [DATASET_ID],
        snapshotRevision: FIRST_REVISION,
      }),
    ).rejects.toBe(loadError);

    const { DatasetDuckDbCoordinator } =
      await import("@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator");
    expect(
      DatasetDuckDbCoordinator.hasPublicSnapshotDatasetOwner(DATASET_ID),
    ).toBe(true);
    expect(
      DatasetDuckDbCoordinator.isPublicSnapshotDatasetOwner({
        datasetId: DATASET_ID,
        owner: {
          bucket: PUBLIC_BUCKET,
          dashboardId: DASHBOARD_A_ID,
          snapshotRevision: FIRST_REVISION,
        },
      }),
    ).toBe(false);
  });

  it("keeps the newest requested revision in DuckDB when an older load finishes later", async () => {
    const firstLoad = createDeferred<void>();
    const { getLoadedRevision } = configureRevisionRace(firstLoad);
    const { LocalPublicDatasetRawDataClient } = await getRawDataClient();
    const firstRevisionPromise = loadRevision({
      client: LocalPublicDatasetRawDataClient,
      snapshotRevision: FIRST_REVISION,
    });
    await vi.waitFor(() => {
      expect(loadParquetMock).toHaveBeenCalledTimes(1);
    });

    const secondRevisionPromise = loadRevision({
      client: LocalPublicDatasetRawDataClient,
      snapshotRevision: SECOND_REVISION,
    });
    await flushMicrotasks();
    firstLoad.resolve();

    await Promise.all([firstRevisionPromise, secondRevisionPromise]);

    expect(getLoadedRevision()).toBe(SECOND_REVISION);
  });
});
