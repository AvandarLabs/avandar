/**
 * Pins how a virtual dataset's current SQL decides what a query loads: a table
 * loaded into DuckDB is reloaded once its dataset's SQL changes, and only then,
 * and SQL that ends up reading its own dataset fails the query.
 */

import { MIMEType } from "@avandar/utils";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";

const VIRTUAL_ID = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const VIRTUAL_B_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const VIRTUAL_C_ID = "77777777-7777-4777-8777-777777777777" as Dataset.Id;
const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";
const OUTER_SQL = `SELECT * FROM "${VIRTUAL_ID}"`;
const READ_B_SQL = `SELECT * FROM "${VIRTUAL_B_ID}"`;
const SQL_BEFORE_EDIT = "SELECT 1 AS edition";
const SQL_AFTER_EDIT = "SELECT 2 AS edition";
const CYCLE_ERROR = `Cyclic virtual dataset definition: dataset '${VIRTUAL_ID}'`;

/**
 * More definition reads than any test here needs. A cycle that is not caught
 * would otherwise recurse forever without yielding, which hangs the run
 * instead of failing it.
 */
const MAX_DEFINITION_READS = 25;

let relationCache = createInMemoryRelationCache();

const {
  datasetColumnGetAllMock,
  datasetGetAllMock,
  getTableOrViewNamesMock,
  getVirtualRelationDefinitionsMock,
  loadColumnReplacementsMock,
  loadParquetMock,
  localDatasetGetAllMock,
  runRawQueryMock,
  sourceDatasetGetAllMock,
  virtualDatasetGetAllMock,
} = vi.hoisted(() => {
  return {
    datasetColumnGetAllMock: vi.fn(),
    datasetGetAllMock: vi.fn(),
    getTableOrViewNamesMock: vi.fn(),
    getVirtualRelationDefinitionsMock: vi.fn(),
    loadColumnReplacementsMock: vi.fn(),
    loadParquetMock: vi.fn(),
    localDatasetGetAllMock: vi.fn(),
    runRawQueryMock:
      vi.fn<
        (rawSql: string, options?: { returnType?: string }) => Promise<unknown>
      >(),
    sourceDatasetGetAllMock: vi.fn(),
    virtualDatasetGetAllMock: vi.fn(),
  };
});

function _cachedClient(getAll: unknown) {
  return {
    withCache: () => {
      return {
        withEnsureQueryData: () => {
          return { getAll };
        },
      };
    },
  };
}

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: vi.fn(),
      getTableOrViewNames: getTableOrViewNamesMock,
      loadParquet: loadParquetMock,
      runRawQuery: runRawQueryMock,
    },
  };
});
vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      getById: vi.fn(),
      ..._cachedClient(localDatasetGetAllMock),
    },
  };
});
vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return { DatasetClient: _cachedClient(datasetGetAllMock) };
});
vi.mock("@/clients/datasets/DatasetColumnClient", () => {
  return { DatasetColumnClient: _cachedClient(datasetColumnGetAllMock) };
});
vi.mock("@/clients/datasets/source-datasets/CsvFileDatasetClient", () => {
  return { CsvFileDatasetClient: _cachedClient(sourceDatasetGetAllMock) };
});
vi.mock("@/clients/datasets/source-datasets/VirtualDatasetClient", () => {
  return { VirtualDatasetClient: _cachedClient(virtualDatasetGetAllMock) };
});
vi.mock(
  "@/lib/dataDictionaries/loadColumnReplacements/loadColumnReplacements",
  () => {
    return { loadColumnReplacements: loadColumnReplacementsMock };
  },
);
vi.mock(
  "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions")
      >();
    return {
      ...original,
      getVirtualRelationDefinitions: getVirtualRelationDefinitionsMock,
    };
  },
);

let QueryMediatorFactory: typeof QueryMediatorFactoryType;

beforeAll(async () => {
  ({ QueryMediatorFactory } =
    await import("@/clients/qetl/QueryMediator/QueryMediator"));
});

/** Each virtual dataset's current SQL, which both virtual record reads use. */
let virtualSqlByDatasetId: Record<string, string> = {};

/** The datasets each statement reads. A statement not listed reads none. */
let dependenciesBySql: Record<string, readonly Dataset.Id[]> = {};

/** Changes a virtual dataset's SQL, naming the virtual datasets it reads. */
function _editVirtualSql(
  options: Readonly<{
    datasetId?: Dataset.Id;
    rawSql: string;
    reads?: readonly Dataset.Id[];
  }>,
): void {
  const { datasetId = VIRTUAL_ID, rawSql, reads = [] } = options;
  virtualSqlByDatasetId = { ...virtualSqlByDatasetId, [datasetId]: rawSql };
  dependenciesBySql = { ...dependenciesBySql, [rawSql]: reads };
}

/** Points every virtual record and dataset read at the current SQL. */
function _mockVirtualRecords(): void {
  datasetGetAllMock.mockImplementation(
    async (query: { where: { id: { in: readonly string[] } } }) => {
      return query.where.id.in.map((id) => {
        return {
          id,
          name: "virtual",
          sourceType: "virtual",
          workspaceId: "workspace-1",
        };
      });
    },
  );
  virtualDatasetGetAllMock.mockImplementation(
    async (query: { where: { dataset_id: { in: readonly string[] } } }) => {
      return query.where.dataset_id.in.map((datasetId) => {
        return { datasetId, rawSql: virtualSqlByDatasetId[datasetId] };
      });
    },
  );
  getVirtualRelationDefinitionsMock.mockImplementation(
    async (datasetIds: readonly string[]) => {
      if (
        getVirtualRelationDefinitionsMock.mock.calls.length >
        MAX_DEFINITION_READS
      ) {
        throw new Error("Too many definition reads");
      }
      return Object.fromEntries(
        datasetIds.map((datasetId) => {
          const rawSql = virtualSqlByDatasetId[datasetId] ?? "";
          return [datasetId, makeVirtualRelationDefinition(rawSql)];
        }),
      );
    },
  );
}

/** Tracks the tables `loadParquet` loads as the tables DuckDB holds. */
function _mockLoadedTables(): void {
  const loadedTableNames = new Set<string>();
  getTableOrViewNamesMock.mockImplementation(async () => {
    return [...loadedTableNames];
  });
  loadParquetMock.mockImplementation(
    async ({ tableName }: { tableName: string }) => {
      loadedTableNames.add(tableName);
      return {};
    },
  );
}

/** Runs a statement, by default the one that reads the virtual dataset. */
async function _runQuery(rawSql: string = OUTER_SQL): Promise<void> {
  const mediator = QueryMediatorFactory.create("QueryMediator", {
    state: {
      getQueryDependencies: async (sql) => {
        return [...(dependenciesBySql[sql] ?? [])];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [VIRTUAL_ID, VIRTUAL_B_ID, VIRTUAL_C_ID];
      },
      relationCache,
      principalKey: PRINCIPAL_KEY,
    },
  });
  await mediator.runQuery({ rawSql });
}

/** The defining SQL of every nested query QETL ran to acquire the dataset. */
function _getAcquiredSql(): string[] {
  return runRawQueryMock.mock.calls.flatMap(([rawSql, options]) => {
    return options?.returnType === "parquet" ? [rawSql] : [];
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  QueryableRelationColumns.clear();
  relationCache = createInMemoryRelationCache();
  virtualSqlByDatasetId = {};
  dependenciesBySql = { [OUTER_SQL]: [VIRTUAL_ID] };
  _mockVirtualRecords();
  _mockLoadedTables();
  datasetColumnGetAllMock.mockResolvedValue([]);
  localDatasetGetAllMock.mockResolvedValue([]);
  sourceDatasetGetAllMock.mockResolvedValue([]);
  loadColumnReplacementsMock.mockResolvedValue({
    replacementsByDatasetId: {},
    projectionKeyByDatasetId: {
      [VIRTUAL_ID]: "no-projection",
      [VIRTUAL_B_ID]: "no-projection",
      [VIRTUAL_C_ID]: "no-projection",
    },
  });
  runRawQueryMock.mockImplementation(async (_rawSql, options) => {
    return options?.returnType === "parquet"
      ? new Blob(["nested"], { type: MIMEType.APPLICATION_PARQUET })
      : { data: [] };
  });
  _editVirtualSql({ rawSql: SQL_BEFORE_EDIT });
});

describe("QueryMediator virtual dataset definition", () => {
  it("reloads a loaded virtual dataset once its SQL changes", async () => {
    await _runQuery();
    // The storage tier already holds the edited SQL's rows.
    await relationCache.write({
      identity: {
        principal: PRINCIPAL_KEY,
        relation: { kind: "dataset", id: VIRTUAL_ID },
        definition: makeVirtualRelationDefinition(SQL_AFTER_EDIT),
        sourceVersion: undefined,
      },
      columns: "all",
      payload: new Blob(["edited"], { type: MIMEType.APPLICATION_PARQUET }),
      staleAt: undefined,
    });

    _editVirtualSql({ rawSql: SQL_AFTER_EDIT });
    await _runQuery();

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    // Served from the storage tier: the edited SQL never ran.
    expect(_getAcquiredSql()).toEqual([SQL_BEFORE_EDIT]);
  });

  it("acquires a virtual dataset with its new SQL when the storage tier holds only the old rows", async () => {
    await _runQuery();

    _editVirtualSql({ rawSql: SQL_AFTER_EDIT });
    await _runQuery();

    expect(_getAcquiredSql()).toEqual([SQL_BEFORE_EDIT, SQL_AFTER_EDIT]);
    expect(loadParquetMock).toHaveBeenCalledTimes(2);
  });

  it("acquires with the definition's SQL once, even when the virtual record read disagrees", async () => {
    // The definitions read already holds the edited SQL while the virtual
    // record read acquisition makes is still cached with the old SQL.
    _editVirtualSql({ rawSql: SQL_AFTER_EDIT });
    virtualDatasetGetAllMock.mockResolvedValue([
      { datasetId: VIRTUAL_ID, rawSql: SQL_BEFORE_EDIT },
    ]);

    await _runQuery();
    await _runQuery();

    expect(_getAcquiredSql()).toEqual([SQL_AFTER_EDIT]);
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("keeps serving a loaded virtual dataset whose SQL is unchanged", async () => {
    await _runQuery();
    await _runQuery();
    await _runQuery();

    expect(loadParquetMock).toHaveBeenCalledTimes(1);
    expect(_getAcquiredSql()).toEqual([SQL_BEFORE_EDIT]);
  });

  it("fails instead of recursing when an edited virtual dataset reads itself", async () => {
    await _runQuery();

    _editVirtualSql({ rawSql: OUTER_SQL, reads: [VIRTUAL_ID] });

    await expect(_runQuery()).rejects.toThrow(CYCLE_ERROR);
    expect(loadParquetMock).toHaveBeenCalledTimes(1);
  });

  it("fails instead of recursing when two virtual datasets read each other", async () => {
    _editVirtualSql({ rawSql: READ_B_SQL, reads: [VIRTUAL_B_ID] });
    _editVirtualSql({
      datasetId: VIRTUAL_B_ID,
      rawSql: OUTER_SQL,
      reads: [VIRTUAL_ID],
    });

    await expect(_runQuery()).rejects.toThrow(CYCLE_ERROR);
    expect(loadParquetMock).not.toHaveBeenCalled();
  });

  it("loads a virtual dataset once SQL that read itself is corrected", async () => {
    _editVirtualSql({ rawSql: OUTER_SQL, reads: [VIRTUAL_ID] });
    const failedQuery = _runQuery();
    // Waits for the failed query's lease, so it settles only once that is
    // released.
    const queuedQuery = _runQuery("SELECT 3 AS unrelated");
    await expect(failedQuery).rejects.toThrow(CYCLE_ERROR);
    await expect(queuedQuery).resolves.toBeUndefined();

    _editVirtualSql({ rawSql: SQL_AFTER_EDIT });
    await _runQuery();

    expect(_getAcquiredSql()).toEqual([SQL_AFTER_EDIT]);
  });

  it("runs a virtual dataset's SQL when the two datasets it reads share a dependency", async () => {
    const readBAndCSql = `SELECT * FROM "${VIRTUAL_B_ID}", "${VIRTUAL_C_ID}"`;
    const readCSql = `SELECT * FROM "${VIRTUAL_C_ID}"`;
    _editVirtualSql({
      rawSql: readBAndCSql,
      reads: [VIRTUAL_B_ID, VIRTUAL_C_ID],
    });
    _editVirtualSql({
      datasetId: VIRTUAL_B_ID,
      rawSql: readCSql,
      reads: [VIRTUAL_C_ID],
    });
    _editVirtualSql({ datasetId: VIRTUAL_C_ID, rawSql: SQL_AFTER_EDIT });

    await _runQuery();

    // Each dataset's SQL runs only after the datasets it reads are loaded.
    expect(_getAcquiredSql().at(-1)).toBe(readBAndCSql);
  });
});
