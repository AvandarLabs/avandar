/**
 * Tests how the storage relation cache hands cached payloads to the loader,
 * and how the loader applies each relation's precomputed replacements.
 */

import { MIMEType, prop } from "@avandar/utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import { registerParquetFile } from "@/clients/DuckDbClient/duckDbFileRegistry";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { RelationLoading } from "@/clients/qetl/QueryMediator/relationLoading/RelationLoading";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  RawQueryOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type {
  QetlRunQuery,
  RelationSource,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";

const DATASET_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa" as Dataset.Id;
const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";

/** A run-query stub; the tests never call it, so no query runs. */
function _createRunQueryStub(): QetlRunQuery {
  return createPartialDoubleForTest<QetlRunQuery>(vi.fn());
}

const { getWrapperForRefMock, loadParquetMock } = vi.hoisted(() => {
  return { getWrapperForRefMock: vi.fn(), loadParquetMock: vi.fn() };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { loadParquet: loadParquetMock } };
});

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return { registerParquetFile: vi.fn(async () => {}) };
});

vi.mock("@/clients/qetl/RelationRegistry/RelationRegistry", () => {
  return { getWrapperForRef: getWrapperForRefMock };
});

vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/createRegistryForFetch",
  () => {
    return { createRegistryForFetch: vi.fn() };
  },
);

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

  it("keeps the new grant's table usable after a cancelled relation load", async ({ onTestFinished }) => {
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
      connect: async () => ({ query: async () => {} }),
      getDb: async () => ({}),
      dropTableViewAndFile: async ({ tableOrViewName }: { tableOrViewName: string }) => {
        if (registeredFiles.get(tableOrViewName) === oldBlob && controller.signal.aborted) {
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
    loadParquetMock.mockImplementation((options: Parameters<typeof loadParquetIntoDuckDb>[0]) => {
      return loadParquetIntoDuckDb({ ...options, client });
    });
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
    const oldLoad = DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
      datasetIds: [DATASET_ID, otherDatasetId],
      operation: async (lease) => {
        await RelationLoading.loadRelationBytes({
          ...loadOptions,
          datasetDuckDbLease: lease,
          signal: controller.signal,
          relations: [oldRelation, { ...oldRelation, datasetId: otherDatasetId }],
        });
      },
    });
    const oldRejection = expect(oldLoad).rejects.toBe(reason);
    await Promise.all([pausedRegistration.promise, otherRegistration.promise]);
    const freshLoad = DatasetDuckDbCoordinator.runCoordinatedDatasetDuckDbOperation({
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
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    finishPausedRegistration.resolve();
    await Promise.all([oldRejection, freshLoad]);

    expect(events).toEqual(["cancelled load cleaned up", "new grant started"]);
    expect(views.get(DATASET_ID)).toBe(freshBlob);
    expect(() => {
      DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID]);
    }).not.toThrow();
    expect(QueryableRelationColumns.getColumns(DATASET_ID)).toBe("all");
  });

  it("never records a cancelled relation as queryable", async ({ onTestFinished }) => {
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
    expect(loadParquetMock).toHaveBeenCalledWith(expect.objectContaining({ signal: controller.signal }));
    expect(QueryableRelationColumns.getColumns(DATASET_ID)).toBeUndefined();
    expect(() => DatasetDuckDbCoordinator.assertWorkspaceDatasetTables([DATASET_ID])).toThrow("invalid table");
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

describe("virtual dataset definitions", () => {
  const VIRTUAL_SQL = 'SELECT * FROM "aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa"';

  it("probes a dataset under the definition it was given", async () => {
    const relationCache = createInMemoryRelationCache();
    const probeSpy = vi.spyOn(relationCache, "probe");

    await RelationLoading.probeStorageRelationCache({
      datasetIds: [DATASET_ID],
      neededByDatasetId: {},
      relationCache,
      principalKey: PRINCIPAL_KEY,
      definitionByDatasetId: {
        [DATASET_ID]: { kind: "virtual_sql", text: VIRTUAL_SQL },
      },
    });

    expect(probeSpy.mock.calls[0]?.[0][0]?.definition).toEqual({
      kind: "virtual_sql",
      text: VIRTUAL_SQL,
    });
  });

  it("stores acquired virtual rows under the SQL they were acquired with", async () => {
    getWrapperForRefMock.mockReturnValue({
      acquire: async () => {
        return {
          ref: { kind: "dataset", id: DATASET_ID },
          parquetBlob: new Blob(["rows"]),
          sourceVersion: undefined,
          maxAgeMs: 60_000,
        };
      },
    });
    const relationSource = createPartialDoubleForTest<RelationSource>({
      sourceType: "virtual",
      dataset: { id: DATASET_ID, workspaceId: "workspace-1", name: "linked" },
      sourceDataset: { datasetId: DATASET_ID, rawSql: VIRTUAL_SQL },
    });

    const [fetched] = await RelationLoading.fetchRelationBytes({
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      growFromColumnsByDatasetId: {},
      neededByDatasetId: {},
      relationSources: [relationSource],
      runQuery: _createRunQueryStub(),
    });
    const relationCache = createInMemoryRelationCache();
    const writeSpy = vi.spyOn(relationCache, "write");
    loadParquetMock.mockResolvedValue({});
    await RelationLoading.loadRelationBytes({
      columnReplacements: undefined,
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      principalKey: PRINCIPAL_KEY,
      relationCache,
      relations: [fetched!],
      relationsToStore: [fetched!],
    });

    expect(fetched?.definition).toEqual({
      kind: "virtual_sql",
      text: VIRTUAL_SQL,
    });
    expect(fetched?.staleAt).toBeGreaterThan(Date.now());
    expect(writeSpy.mock.calls[0]?.[0].identity.definition).toEqual({
      kind: "virtual_sql",
      text: VIRTUAL_SQL,
    });
  });
});

describe("RelationLoading.fetchRelationBytes progress", () => {
  const SECOND_ID = "aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa" as Dataset.Id;

  function _csvSource(id: Dataset.Id): RelationSource {
    return createPartialDoubleForTest<RelationSource>({
      sourceType: "csv_file",
      dataset: { id, workspaceId: "workspace-1", name: id },
      sourceDataset: { datasetId: id },
    });
  }

  it("reports each dataset once its bytes arrive, in fetch order", async () => {
    const order: string[] = [];
    getWrapperForRefMock.mockReturnValue({
      acquire: async (request: { ref: { id: string } }) => {
        order.push(`acquire ${request.ref.id}`);
        return {
          ref: request.ref,
          parquetBlob: new Blob(["rows"]),
          sourceVersion: undefined,
          maxAgeMs: undefined,
        };
      },
    });

    await RelationLoading.fetchRelationBytes({
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      growFromColumnsByDatasetId: {},
      neededByDatasetId: {},
      relationSources: [_csvSource(DATASET_ID), _csvSource(SECOND_ID)],
      runQuery: _createRunQueryStub(),
      onRelationFetched: (datasetId) => {
        order.push(`fetched ${datasetId}`);
      },
    });

    expect(order).toEqual([
      `acquire ${DATASET_ID}`,
      `fetched ${DATASET_ID}`,
      `acquire ${SECOND_ID}`,
      `fetched ${SECOND_ID}`,
    ]);
  });

  it("still returns every relation when the listener throws", async () => {
    getWrapperForRefMock.mockReturnValue({
      acquire: async (request: { ref: { id: string } }) => {
        return {
          ref: request.ref,
          parquetBlob: new Blob(["rows"]),
          sourceVersion: undefined,
          maxAgeMs: undefined,
        };
      },
    });
    const onRelationFetched = vi.fn(() => {
      throw new Error("listener failed");
    });

    const fetched = await RelationLoading.fetchRelationBytes({
      datasetDuckDbLease: {} as DatasetDuckDbLease,
      growFromColumnsByDatasetId: {},
      neededByDatasetId: {},
      relationSources: [_csvSource(DATASET_ID), _csvSource(SECOND_ID)],
      runQuery: _createRunQueryStub(),
      onRelationFetched,
    });

    expect(fetched.map(prop("datasetId"))).toEqual([DATASET_ID, SECOND_ID]);
    expect(onRelationFetched).toHaveBeenCalledTimes(2);
  });
});
