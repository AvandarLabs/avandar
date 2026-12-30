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
  makeLocatedColumnsWithNotes,
  postgresSourceGetAllMock,
  projectParquetBlobMock,
  resetLocatedCoverageTestState,
  runRawQueryMock,
  writeCachedLocatedBlob,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { getProjectionKey } from "@/clients/qetl/QueryMediator/relationLoading/getColumnReplacementsFromColumns/getColumnReplacementsFromColumns";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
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

const SOURCE_MOCK_BY_TYPE = {
  csv_file: csvSourceGetAllMock,
  google_sheets: googleSheetsSourceGetAllMock,
  postgres_table: postgresSourceGetAllMock,
} as const;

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
  SOURCE_MOCK_BY_TYPE[sourceType].mockResolvedValue([
    { datasetId: LOCATED_DATASET_ID },
  ]);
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

async function _expectCoverage(
  expected: readonly string[] | "all",
): Promise<void> {
  expect(await _readStoredCoverage()).toEqual(expected);
  expect(QueryableRelationColumns.getColumns(LOCATED_DATASET_ID)).toEqual(
    expected,
  );
}

function _expectJoinedLoad(columns?: readonly string[]): void {
  if (columns !== undefined) {
    expect(acquireMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ columns }),
      expect.anything(),
    );
  }
  expect(loadParquetMock).toHaveBeenLastCalledWith(
    expect.objectContaining({
      locationJoin: expect.objectContaining({ lookupRowCount: 1 }),
    }),
  );
}

async function _setupLocatedWithIdAndNotes() {
  _mockSourceRecord("csv_file");
  datasetColumnGetAllMock.mockResolvedValue([
    ...makeLocatedColumnsWithNotes(),
    makeLocatedColumnForTest({
      id: "33333333-3333-4333-8333-333333333307" as DatasetColumn.Id,
      originalName: "id",
      name: "id",
      columnIdx: 6,
    }),
  ]);
  return await _createSingleDatasetMediator();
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
      await _expectCoverage("all");
    },
  );

  it("expands latitude to stored address inputs with no physical lookup outputs", async () => {
    _mockSourceRecord("csv_file");
    const mediator = await _createSingleDatasetMediator();
    await mediator.runQuery({
      rawSql: `SELECT "latitude" FROM "${LOCATED_DATASET_ID}"`,
    });
    const needed = acquireMock.mock.calls[0]?.[0]?.columns;
    expect(needed).toEqual(["city", "street"]);
    expect(projectParquetBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: ["city", "street"] }),
    );
    await _expectCoverage(["city", "street"]);
    _expectJoinedLoad();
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
    expect(acquireMock.mock.calls[0]?.[0]?.columns).toEqual([
      "city",
      "street",
    ]);
    expect(projectParquetBlobMock).toHaveBeenCalledWith(
      expect.objectContaining({ columns: ["city", "street"] }),
    );
    await _expectCoverage(["city", "street"]);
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
    _expectJoinedLoad(["city", "notes", "street"]);
    expect(loadParquetMock.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({
        locationJoin: expect.objectContaining({
          lookupCsvText: expect.stringContaining(
            makeFoundLocationForTest().addressKey,
          ),
        }),
      }),
    );
    await _expectCoverage(["city", "notes", "street"]);
  });

  it("skips the join on all-column physical drift while letting an ordinary query still run", async () => {
    await writeCachedLocatedBlob({
      cache: relationCache,
      principal: LOCATED_PRINCIPAL_KEY,
      payload: ACQUIRED_PARQUET_BLOB,
    });
    const innerRunRawQuery = _installRealDriftedParquetLoader([
      "street",
      "notes",
    ]);
    runRawQueryMock.mockResolvedValue({ data: [{ street: "221B Baker St" }] });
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

  it("covers location joins for cold narrow and widened public and row-numbered queries naming uppercase location outputs", async () => {
    const mediator = await _setupLocatedWithIdAndNotes();
    await mediator.runQuery({
      rawSql: `SELECT id, LATITUDE FROM "${LOCATED_DATASET_ID}"`,
    });
    _expectJoinedLoad(["city", "id", "street"]);

    relationCache = resetLocatedCoverageTestState();
    const widenedMediator = await _setupLocatedWithIdAndNotes();
    await widenedMediator.runQuery({
      rawSql: `SELECT notes FROM "${LOCATED_DATASET_ID}"`,
    });
    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    await widenedMediator.runQuery({
      rawSql: `SELECT ROW_NUMBER() OVER () AS rn, LATITUDE FROM "${LOCATED_DATASET_ID}"`,
    });
    _expectJoinedLoad(["city", "notes", "street"]);
  });
});
