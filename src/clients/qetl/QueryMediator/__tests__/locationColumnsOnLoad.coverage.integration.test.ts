/**
 * Integration tests verifying catalog-first ordering, source-type joined loads,
 * physical coverage narrowing, narrow-to-wider reload on location demand, and
 * safe fallback on `"all"` physical header drift.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  ACQUIRED_PARQUET_BLOB,
  acquireMock,
  createLocatedWorkspaceMediator,
  csvSourceGetAllMock,
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  googleSheetsSourceGetAllMock,
  loadParquetMock,
  LOCATED_NOTES_COLUMN_ID,
  postgresSourceGetAllMock,
  projectParquetBlobMock,
  resetLocatedCoverageTestState,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { ILogger } from "@avandar/logger";

const { registerParquetFileMock } = vi.hoisted(() => {
  return { registerParquetFileMock: vi.fn(async () => {}) };
});

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return {
    registerCsvFile: vi.fn(async () => {}),
    registerParquetFile: registerParquetFileMock,
  };
});

let relationCache: InMemoryRelationCache;

function _mockSourceRecord(
  sourceType: "csv_file" | "google_sheets" | "postgres_table",
): void {
  datasetGetAllMock.mockResolvedValue([
    {
      id: LOCATED_DATASET_ID,
      name: `dataset-${sourceType}`,
      sourceType,
      workspaceId: LOCATED_WORKSPACE_ID,
    },
  ]);
  if (sourceType === "csv_file") {
    csvSourceGetAllMock.mockResolvedValue([{ datasetId: LOCATED_DATASET_ID }]);
  }
  if (sourceType === "google_sheets") {
    googleSheetsSourceGetAllMock.mockResolvedValue([
      { datasetId: LOCATED_DATASET_ID },
    ]);
  }
  if (sourceType === "postgres_table") {
    postgresSourceGetAllMock.mockResolvedValue([
      { datasetId: LOCATED_DATASET_ID },
    ]);
  }
}

async function _readStoredCoverage(): Promise<
  readonly string[] | "all" | undefined
> {
  const { hits, misses } = await relationCache.probe([
    {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: LOCATED_DATASET_ID },
      definition: undefined,
      sourceVersion: undefined,
      columns: "all",
    },
  ]);
  return hits[0]?.entry.columns ?? misses[0]?.growFrom?.columns;
}

function _createFakeDuckDbClient(
  innerRunRawQuery: ReturnType<typeof vi.fn>,
): DuckDbClientOperations {
  return createPartialDoubleForTest<DuckDbClientOperations>({
    connect: vi.fn(async () => {
      return { query: vi.fn(async () => {}) };
    }),
    closeConnection: vi.fn(async () => {}),
    dropTableViewAndFile: vi.fn(async () => {}),
    getDb: vi.fn(async () => {
      return { dropFile: vi.fn(async () => {}) };
    }),
    logger: createPartialDoubleForTest<ILogger>({
      warn: vi.fn(),
      error: vi.fn(),
      log: vi.fn(),
    }),
    runRawQuery: innerRunRawQuery,
  });
}

function _installRealDriftedParquetLoader(
  storedHeaders: readonly string[],
): ReturnType<typeof vi.fn> {
  const describeRows = storedHeaders.map((columnName) => {
    return { column_name: columnName, column_type: "VARCHAR" };
  });
  const innerRunRawQuery = vi.fn(async (queryString: string) => {
    return queryString.startsWith("DESCRIBE")
      ? { data: describeRows }
      : { data: [{ count: 1n }] };
  });
  const fakeDuckDb = _createFakeDuckDbClient(innerRunRawQuery);
  loadParquetMock.mockImplementation(
    async (options: Readonly<DuckDbLoadParquetOptions>) => {
      return await loadParquetIntoDuckDb({
        ...options,
        client: fakeDuckDb,
        datasetDuckDbLease: options.datasetDuckDbLease as DatasetDuckDbLease,
      });
    },
  );
  return innerRunRawQuery;
}

beforeEach(() => {
  relationCache = resetLocatedCoverageTestState();
});

afterEach(() => {
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

function _createSingleDatasetMediator() {
  return createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async () => {
      return [LOCATED_DATASET_ID];
    },
  });
}

function _assertRenamedLocationLoad(): void {
  const loadCall = loadParquetMock.mock.calls[0]?.[0] as Record<
    string,
    unknown
  >;
  expect(loadCall).toEqual(
    expect.objectContaining({
      tableName: LOCATED_DATASET_ID,
      columnReplacements: {
        street: expect.objectContaining({ alias: "street_name" }),
      },
      locationJoin: expect.objectContaining({
        lookupRowCount: 1,
        outputColumnNames: {
          latitude: "lat_display",
          longitude: "longitude",
          locationMatch: "location_match",
        },
      }),
    }),
  );
  expect(
    Object.keys(loadCall.columnReplacements as Record<string, unknown>),
  ).not.toContain("latitude");
}

function _makeRenamedLocatedColumnsWithNotes() {
  return [
    ...makeLocatedColumnsForTest({
      street: { originalName: "street", name: "street_name" },
      latitude: { originalName: "latitude", name: "lat_display" },
    }),
    makeLocatedColumnForTest({
      id: LOCATED_NOTES_COLUMN_ID,
      originalName: "notes",
      name: "notes",
      columnIdx: 5,
    }),
  ];
}

describe("QueryMediator located view loads and physical coverage", () => {
  it.each(["csv_file", "google_sheets", "postgres_table"] as const)(
    "loads a joined select-star view with one column read and no virtual output replacements for %s sources",
    async (sourceType) => {
      _mockSourceRecord(sourceType);
      datasetColumnGetAllMock.mockResolvedValue(
        _makeRenamedLocatedColumnsWithNotes(),
      );
      const mediator = await _createSingleDatasetMediator();

      await mediator.runQuery({
        rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
      });

      expect(datasetColumnGetAllMock).toHaveBeenCalledTimes(1);
      expect(loadParquetMock).toHaveBeenCalledTimes(1);
      _assertRenamedLocationLoad();
      expect(await _readStoredCoverage()).toBe("all");
      expect(QueryableRelationColumns.getColumns(LOCATED_DATASET_ID)).toBe(
        "all",
      );
    },
  );

  it("expands latitude to stored address inputs with no physical lookup outputs", async () => {
    _mockSourceRecord("csv_file");
    const mediator = await _createSingleDatasetMediator();

    await mediator.runQuery({
      rawSql: `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`,
    });

    const needed = acquireMock.mock.calls[0]?.[0]?.columns as
      | readonly string[]
      | "all";
    expect(needed).toContain("street");
    expect(needed).toContain("city");
    expect(needed).not.toContain("latitude");
    expect(needed).not.toContain("longitude");
    expect(needed).not.toContain("location_match");
    expect(projectParquetBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: ["city", "street"] }),
    );
    expect(await _readStoredCoverage()).toEqual(["city", "street"]);
    expect(QueryableRelationColumns.getColumns(LOCATED_DATASET_ID)).toEqual([
      "city",
      "street",
    ]);
    expect(loadParquetMock).toHaveBeenCalledWith(
      expect.objectContaining({
        locationJoin: expect.objectContaining({ lookupRowCount: 1 }),
      }),
    );
  });

  it("narrows acquisition to stored address inputs for explicit neededColumnsByDatasetId overrides", async () => {
    _mockSourceRecord("csv_file");
    datasetColumnGetAllMock.mockResolvedValue(
      _makeRenamedLocatedColumnsWithNotes(),
    );
    const mediator = await _createSingleDatasetMediator();

    await mediator.runQuery({
      rawSql: [
        'CREATE TABLE "staging" AS SELECT "lat_display"',
        `FROM "${LOCATED_DATASET_ID}"`,
      ].join(" "),
      neededColumnsByDatasetId: { [LOCATED_DATASET_ID]: ["lat_display"] },
    });

    const acquiredColumns = acquireMock.mock.calls[0]?.[0]?.columns;
    expect(acquiredColumns).toEqual(["city", "street"]);
    expect(acquiredColumns).not.toContain("notes");
    expect(acquiredColumns).not.toContain("lat_display");
    expect(acquiredColumns).not.toContain("latitude");
    expect(projectParquetBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: ["city", "street"] }),
    );
    expect(await _readStoredCoverage()).toEqual(["city", "street"]);
    expect(QueryableRelationColumns.getColumns(LOCATED_DATASET_ID)).toEqual([
      "city",
      "street",
    ]);
    _assertRenamedLocationLoad();
  });

  it("runs a narrow ordinary query without a join, then reloads wider with a join on location demand", async () => {
    _mockSourceRecord("csv_file");
    const mediator = await _createSingleDatasetMediator();

    await mediator.runQuery({
      rawSql: `SELECT "notes" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(loadParquetMock).toHaveBeenCalledTimes(1);
    const firstLoad = loadParquetMock.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(Object.keys(firstLoad).sort()).toEqual([
      "blob",
      "columnReplacements",
      "datasetDuckDbLease",
      "tableName",
    ]);
    expect(await _readStoredCoverage()).toEqual(["notes"]);

    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    await mediator.runQuery({
      rawSql: `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(acquireMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ columns: ["city", "notes", "street"] }),
      expect.anything(),
    );
    expect(loadParquetMock.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({
        locationJoin: expect.objectContaining({
          lookupRowCount: 1,
          lookupCsvText: expect.stringContaining(
            makeFoundLocationForTest().addressKey,
          ),
        }),
      }),
    );
    expect(await _readStoredCoverage()).toEqual(["city", "notes", "street"]);
    expect(QueryableRelationColumns.getColumns(LOCATED_DATASET_ID)).toEqual([
      "city",
      "notes",
      "street",
    ]);
  });

  it("skips the join on all-column physical drift while letting an ordinary query still run", async () => {
    await relationCache.write({
      identity: {
        principal: LOCATED_PRINCIPAL_KEY,
        relation: { kind: "dataset", id: LOCATED_DATASET_ID },
        definition: undefined,
        sourceVersion: undefined,
      },
      columns: "all",
      payload: ACQUIRED_PARQUET_BLOB,
      staleAt: undefined,
    });
    const innerRunRawQuery = _installRealDriftedParquetLoader([
      "street",
      "notes",
    ]);
    runRawQueryMock.mockResolvedValue({
      data: [{ street: "221B Baker St" }],
    });
    const mediator = await _createSingleDatasetMediator();

    const result = await mediator.runQuery({
      rawSql: `SELECT "street", "notes" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(result).toEqual({ data: [{ street: "221B Baker St" }] });
    expect(
      innerRunRawQuery.mock.calls.some((call) => {
        return String(call[0]).includes(`ava_geo_${LOCATED_DATASET_ID}`);
      }),
    ).toBe(false);
    expect(LocationReadScope.getTrackedJoinedDatasetIds()).not.toContain(
      LOCATED_DATASET_ID,
    );
    expect(QueryableRelationColumns.isLocationScoped(LOCATED_DATASET_ID)).toBe(
      true,
    );
    expect(
      QueryableRelationColumns.isProjectionCurrent({
        datasetId: LOCATED_DATASET_ID,
        projectionKey: getProjectionKey([]),
      }),
    ).toBe(false);
  });
});
