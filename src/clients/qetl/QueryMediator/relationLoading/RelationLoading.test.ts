import { MIMEType } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { registerParquetFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import {
  DATASET_ID,
  PRINCIPAL_KEY,
  loadParquetMock,
} from "./relationLoading.testFixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";

describe("RelationLoading.probeStorageRelationCache", () => {
  it("serves a cached payload stored without a type as Parquet", async () => {
    const relationCache = createInMemoryRelationCache();
    await relationCache.write({
      identity: {
        principal: PRINCIPAL_KEY,
        relation: { kind: "dataset", id: DATASET_ID },
        definition: undefined,
        sourceVersion: undefined,
      },
      columns: "all",
      payload: new Blob(["parquet-bytes"]),
      staleAt: undefined,
    });

    const probeResult = await RelationLoading.probeStorageRelationCache({
      datasetIds: [DATASET_ID],
      neededByDatasetId: {},
      relationCache,
      principalKey: PRINCIPAL_KEY,
    });
    const { cachedRelations } = probeResult;

    // `registerParquetFile` refuses an untyped blob, so an entry written
    // before acquisition typed its blobs would otherwise fail every load.
    expect(cachedRelations).toHaveLength(1);
    expect(cachedRelations[0]?.parquetBlob.type).toBe(
      MIMEType.APPLICATION_PARQUET,
    );
    expect(cachedRelations[0]?.parquetBlob.size).toBe("parquet-bytes".length);
  });
});

describe("RelationLoading.loadRelationBytes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    QueryableRelationColumns.clear();
    loadParquetMock.mockResolvedValue({});
  });

  it("keeps the new grant's table usable after a cancelled relation load", async ({
    onTestFinished,
  }) => {
    const otherDatasetId = "aaaaaaaa-4444-4444-8444-aaaaaaaaaaaa" as Dataset.Id;
    const controller = new AbortController();
    const reason = new Error("Grant revoked");
    const pausedRegistration = Promise.withResolvers<void>();
    const otherRegistration = Promise.withResolvers<void>();
    const finishPausedRegistration = Promise.withResolvers<void>();
    const otherCleanup = Promise.withResolvers<void>();
    const oldBlob = new Blob(["old grant"]);
    const freshBlob = new Blob(["new grant"]);
    const registeredFiles = new Map<string, Blob>();
    const views = new Map<string, Blob>();
    const events: string[] = [];
    const register = vi.mocked(registerParquetFile);
    onTestFinished(() => {
      finishPausedRegistration.resolve();
      register.mockReset();
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_ID);
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(otherDatasetId);
    });
    register.mockImplementation(async ({ blob, tableName }) => {
      if (blob === oldBlob && tableName === DATASET_ID) {
        pausedRegistration.resolve();
        await finishPausedRegistration.promise;
      }
      if (tableName === otherDatasetId) {
        otherRegistration.resolve();
        await Promise.resolve();
        controller.abort(reason);
      }
      registeredFiles.set(tableName, blob);
    });
    const client = createPartialDoubleForTest<DuckDbClientOperations>({
      closeConnection: async () => {},
      connect: async () => {
        return { query: async () => {} };
      },
      getDb: async () => {
        return {};
      },
      dropTableViewAndFile: async ({
        tableOrViewName,
      }: {
        tableOrViewName: string;
      }) => {
        if (
          registeredFiles.get(tableOrViewName) === oldBlob &&
          controller.signal.aborted
        ) {
          if (tableOrViewName === otherDatasetId) {
            otherCleanup.resolve();
          } else {
            events.push("cancelled load cleaned up");
          }
        }
        views.delete(tableOrViewName);
        registeredFiles.delete(tableOrViewName);
      },
      runRawQuery: async (sql: string, options: RawQueryOptions) => {
        if (sql.startsWith('CREATE VIEW IF NOT EXISTS "$tableName$"')) {
          const tableName = String(options.params?.tableName);
          const blob = registeredFiles.get(tableName);
          if (blob) {
            views.set(tableName, blob);
          }
        }
        return { data: [{ count: 1n }] };
      },
    });
    loadParquetMock.mockImplementation(
      (options: Parameters<typeof loadParquetIntoDuckDb>[0]) => {
        return loadParquetIntoDuckDb({ ...options, client });
      },
    );
    const loadOptions = {
      columnReplacements: undefined,
      principalKey: PRINCIPAL_KEY,
      relationCache: createInMemoryRelationCache(),
      relationsToStore: [],
    };
    const oldRelation = {
      datasetId: DATASET_ID,
      parquetBlob: oldBlob,
      columns: "all",
      staleAt: undefined,
    } as const;
    const oldLoad =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_ID, otherDatasetId],
        operation: async (lease) => {
          await RelationLoading.loadRelationBytes({
            ...loadOptions,
            datasetDuckDbLease: lease,
            signal: controller.signal,
            relations: [
              oldRelation,
              { ...oldRelation, datasetId: otherDatasetId },
            ],
          });
        },
      });
    const oldRejection = expect(oldLoad).rejects.toBe(reason);
    await Promise.all([pausedRegistration.promise, otherRegistration.promise]);
    const freshLoad =
      DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
        datasetIds: [DATASET_ID],
        operation: async (lease) => {
          events.push("new grant started");
          await RelationLoading.loadRelationBytes({
            ...loadOptions,
            datasetDuckDbLease: lease,
            signal: new AbortController().signal,
            relations: [{ ...oldRelation, parquetBlob: freshBlob }],
          });
        },
      });
    await otherCleanup.promise;
    // Give the queued grant a turn while the first registration is paused.
    await new Promise<void>((resolve) => {
      return setTimeout(resolve, 0);
    });
    finishPausedRegistration.resolve();
    await Promise.all([oldRejection, freshLoad]);

    expect(events).toEqual(["cancelled load cleaned up", "new grant started"]);
    expect(views.get(DATASET_ID)).toBe(freshBlob);
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID]);
    }).not.toThrow();
    expect(QueryableRelationColumns.getColumns(DATASET_ID)).toBe("all");
  });

  it("never records a cancelled relation as queryable", async ({
    onTestFinished,
  }) => {
    const controller = new AbortController();
    onTestFinished(() => {
      DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(DATASET_ID);
    });
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: ["old"],
      staleAt: undefined,
    });
    loadParquetMock.mockImplementationOnce(async () => {
      controller.abort();
    });
    const loading = RelationLoading.loadRelationBytes({
      signal: controller.signal,
      columnReplacements: undefined,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      principalKey: PRINCIPAL_KEY,
      relationCache: createInMemoryRelationCache(),
      relations: [
        {
          datasetId: DATASET_ID,
          parquetBlob: new Blob(["parquet"]),
          columns: "all",
          staleAt: undefined,
        },
      ],
      relationsToStore: [],
    });
    await expect(loading).rejects.toMatchObject({ name: "AbortError" });
    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({ signal: controller.signal }),
    );
    expect(QueryableRelationColumns.getColumns(DATASET_ID)).toBeUndefined();
    expect(() => {
      return DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([
        DATASET_ID,
      ]);
    }).toThrow("invalid table");
  });

  it("loads a relation with only the replacements its columns hold, and records its key", async () => {
    await RelationLoading.loadRelationBytes({
      columnReplacements: {
        replacementsByDatasetId: {
          [DATASET_ID]: [
            { originalName: "zip_code", alias: "zip" },
            { originalName: "not_loaded", dataType: "VARCHAR" },
          ],
        },
        projectionKeyByDatasetId: { [DATASET_ID]: "key-1" },
      },
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      principalKey: PRINCIPAL_KEY,
      relationCache: createInMemoryRelationCache(),
      relations: [
        {
          datasetId: DATASET_ID,
          parquetBlob: new Blob(["parquet"]),
          columns: ["zip_code"],
          staleAt: undefined,
        },
      ],
      relationsToStore: [],
    });

    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        columnReplacements: {
          zip_code: { originalName: "zip_code", alias: "zip" },
        },
      }),
    );
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: DATASET_ID,
        projectionKey: "key-2",
      }),
    ).toBe(false);
  });

  it("loads a stored session's relation with no replacements and no key", async () => {
    await RelationLoading.loadRelationBytes({
      columnReplacements: undefined,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      principalKey: PRINCIPAL_KEY,
      relationCache: createInMemoryRelationCache(),
      relations: [
        {
          datasetId: DATASET_ID,
          parquetBlob: new Blob(["parquet"]),
          columns: "all",
          staleAt: undefined,
        },
      ],
      relationsToStore: [],
    });

    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({ columnReplacements: {} }),
    );
  });
});

await vi.hoisted(async () => {
  await import("./relationLoading.testFixtures");
});
