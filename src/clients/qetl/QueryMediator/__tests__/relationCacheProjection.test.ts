/** Pins mediator column projection: subset hits, wider misses, growFrom. */

import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  acquireMock,
  CONCEPT_ID,
  DATASET_ID,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  makeProjectionCacheKey,
  mockAcquirableCsvSource,
  PRINCIPAL_KEY,
  projectParquetBlobMock,
  resetProjectionMocks,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/relationCacheProjection.fixtures";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";
import type { DatasetColumnSource } from "@/clients/qetl/QueryMediator/QueryMediator.types";

let relationCache = createInMemoryRelationCache();
let QueryMediatorFactory: typeof QueryMediatorFactoryType;

beforeAll(async () => {
  ({ QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator"));
});

beforeEach(() => {
  relationCache = resetProjectionMocks();
});

async function _seedCache(columns: readonly string[] | "all"): Promise<void> {
  await relationCache.write({
    identity: {
      principal: PRINCIPAL_KEY,
      relation: { kind: "dataset", id: DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
    },
    columns,
    payload: new Blob(["cached"]),
    staleAt: undefined,
  });
}

async function _heldColumns(): Promise<readonly string[] | "all" | undefined> {
  const { hits, misses } = await relationCache.probe([
    makeProjectionCacheKey("all"),
  ]);
  return hits[0]?.entry.columns ?? misses[0]?.growFrom?.columns;
}

async function _runSelect(columnNames: readonly string[]): Promise<void> {
  const selectList = columnNames
    .map((columnName) => {
      return `"${columnName}"`;
    })
    .join(", ");
  const mediator = QueryMediatorFactory.create("QueryMediator", {
    state: {
      getQueryDependencies: async () => {
        return [DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [DATASET_ID];
      },
      relationCache,
      principalKey: PRINCIPAL_KEY,
    },
  });
  await mediator.runQuery({
    rawSql: `SELECT ${selectList} FROM "${DATASET_ID}"`,
  });
}

async function _runCreateTableAs(
  neededColumnsByDatasetId?: Record<string, readonly string[] | "all">,
): Promise<void> {
  const mediator = QueryMediatorFactory.create("QueryMediator", {
    state: {
      getQueryDependencies: async () => {
        return [DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [DATASET_ID];
      },
      relationCache,
      principalKey: PRINCIPAL_KEY,
    },
  });
  await mediator.runQuery({
    rawSql: `CREATE TABLE "ava_staging_individuals_${CONCEPT_ID}" AS (
      SELECT DISTINCT "a" AS external_id FROM "${DATASET_ID}"
    )`,
    neededColumnsByDatasetId,
  });
}

describe("QueryMediator relation cache projection", () => {
  it("serves a subset from an 'all' cache without reading a dataset record", async () => {
    await _seedCache("all");

    await _runSelect(["a"]);

    expect(datasetGetAllMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("still dispatches when storage cannot serve the same subset query", async () => {
    await _runSelect(["a"]);

    expect(datasetGetAllMock).toHaveBeenCalledTimes(1);
  });

  it("does not serve a wider query from a finite cache, then stores the union", async () => {
    await _seedCache(["a"]);
    mockAcquirableCsvSource();

    await _runSelect(["b"]);

    expect(datasetGetAllMock).toHaveBeenCalledTimes(1);
    expect(acquireMock).toHaveBeenCalledWith(
      expect.objectContaining({
        columns: ["a", "b"],
        ref: { kind: "dataset", id: DATASET_ID },
      }),
      expect.anything(),
    );
    expect(projectParquetBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: ["a", "b"] }),
    );
    expect(await _heldColumns()).toEqual(["a", "b"]);
    expect(relationCache.storedKeys()).toEqual([
      `${PRINCIPAL_KEY}||${DATASET_ID}`,
    ]);
  });

  it("does not skip storage when a queryable table is too narrow", async () => {
    getTableOrViewNamesMock.mockResolvedValue([DATASET_ID]);
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: ["a"],
      staleAt: undefined,
    });

    await _runSelect(["a", "b"]);

    expect(datasetGetAllMock).toHaveBeenCalledTimes(1);
  });

  it("runs a query that names no dataset without reading dataset columns", async () => {
    const mediator = QueryMediatorFactory.create("QueryMediator", {
      state: {
        getQueryDependencies: async () => {
          return [];
        },
        relationCache,
        principalKey: PRINCIPAL_KEY,
      },
    });

    await mediator.runQuery({
      rawSql: "SELECT * FROM (VALUES ('a', 1)) AS literal_rows(label, total)",
    });

    expect(datasetColumnGetAllMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).toHaveBeenCalledTimes(1);
  });

  it("serves a covering queryable table without reading a dataset record", async () => {
    getTableOrViewNamesMock.mockResolvedValue([DATASET_ID]);
    QueryableRelationColumns.remember({
      datasetId: DATASET_ID,
      columns: ["a"],
      staleAt: undefined,
    });

    await _runSelect(["a"]);

    expect(datasetGetAllMock).not.toHaveBeenCalled();
  });

  it("marks acquired rows stale once the source's max age has passed, in both the stored copy and DuckDB's record", async () => {
    const maxAgeMs = 60_000;
    mockAcquirableCsvSource();
    acquireMock.mockResolvedValue({
      ref: { kind: "dataset", id: DATASET_ID },
      parquetBlob: new Blob(["acquired"]),
      sourceVersion: undefined,
      maxAgeMs,
    });

    const queryStartedAt = Date.now();
    await _runSelect(["a"]);
    const queryFinishedAt = Date.now();

    const { hits } = await relationCache.probe([makeProjectionCacheKey(["a"])]);
    expect(hits[0]?.entry.staleAt).toBeGreaterThanOrEqual(
      queryStartedAt + maxAgeMs,
    );
    expect(hits[0]?.entry.staleAt).toBeLessThanOrEqual(
      queryFinishedAt + maxAgeMs,
    );
    expect(
      QueryableRelationColumns.isStale({
        datasetId: DATASET_ID,
        now: queryStartedAt + maxAgeMs - 1,
      }),
    ).toBe(false);
    expect(
      QueryableRelationColumns.isStale({
        datasetId: DATASET_ID,
        now: queryFinishedAt + maxAgeMs,
      }),
    ).toBe(true);
  });

  it("acquires 'all' for a CREATE TABLE AS SELECT with no stated columns", async () => {
    mockAcquirableCsvSource();

    await _runCreateTableAs();

    expect(acquireMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: "all" }),
      expect.anything(),
    );
    expect(projectParquetBlobMock).not.toHaveBeenCalled();
  });

  it("acquires only the columns a CREATE TABLE AS SELECT states it needs", async () => {
    mockAcquirableCsvSource();

    await _runCreateTableAs({ [DATASET_ID]: ["a"] });

    expect(acquireMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: ["a"] }),
      expect.anything(),
    );
    expect(projectParquetBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: ["a"] }),
    );
    expect(await _heldColumns()).toEqual(["a"]);
  });
});

/** A catalog row that renames the stored column `region_raw` to `region`. */
const RENAMED_COLUMN = {
  datasetId: DATASET_ID,
  originalName: "region_raw",
  name: "region",
  detectedDataType: "VARCHAR",
  dataType: "varchar",
};

async function _runRegionSelect(
  datasetColumnSource: DatasetColumnSource | undefined,
): Promise<void> {
  const mediator = QueryMediatorFactory.create("QueryMediator", {
    state: {
      getQueryDependencies: async () => {
        return [DATASET_ID];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [DATASET_ID];
      },
      relationCache,
      principalKey: PRINCIPAL_KEY,
      datasetColumnSource,
    },
  });
  await mediator.runQuery({
    rawSql: `SELECT "region", COUNT(*) FROM "${DATASET_ID}" GROUP BY 1`,
  });
}

describe("QueryMediator dataset column source", () => {
  it("renames a stored relation's columns from the catalog by default", async () => {
    datasetColumnGetAllMock.mockResolvedValue([RENAMED_COLUMN]);
    await _seedCache("all");

    await _runRegionSelect(undefined);

    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        columnReplacements: {
          region_raw: expect.objectContaining({ alias: "region" }),
        },
      }),
    );
  });

  it("serves a preloaded table without reading dataset columns when columns are stored", async () => {
    getTableOrViewNamesMock.mockResolvedValue([DATASET_ID]);

    await _runRegionSelect("stored");

    expect(datasetColumnGetAllMock).not.toHaveBeenCalled();
    expect(runRawQueryMock).toHaveBeenCalledTimes(1);
  });

  it("loads a cached relation as stored when the catalog is unreadable", async () => {
    datasetColumnGetAllMock.mockRejectedValue(
      new Error("permission denied for table dataset_columns"),
    );
    await _seedCache("all");

    await _runRegionSelect("stored");

    expect(datasetColumnGetAllMock).not.toHaveBeenCalled();
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({ columnReplacements: {} }),
    );
    expect(runRawQueryMock).toHaveBeenCalledTimes(1);
  });
});
