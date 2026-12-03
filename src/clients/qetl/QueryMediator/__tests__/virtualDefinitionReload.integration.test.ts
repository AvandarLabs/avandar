/**
 * Pins that a virtual dataset loaded into DuckDB is reloaded on the next query
 * once its SQL changes, and only then.
 */

import { MIMEType } from "@avandar/utils";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { QueryMediatorFactory as QueryMediatorFactoryType } from "@/clients/qetl/QueryMediator/QueryMediator";

const VIRTUAL_ID = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const PRINCIPAL_KEY = "w:11111111-1111-4111-8111-111111111111:user";
const OUTER_SQL = `SELECT * FROM "${VIRTUAL_ID}"`;
const SQL_BEFORE_EDIT = "SELECT 1 AS edition";
const SQL_AFTER_EDIT = "SELECT 2 AS edition";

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

/** Points both virtual record reads QETL makes at `rawSql`. */
function _editVirtualSql(rawSql: string): void {
  virtualDatasetGetAllMock.mockResolvedValue([
    { datasetId: VIRTUAL_ID, rawSql },
  ]);
  getVirtualRelationDefinitionsMock.mockImplementation(
    async (datasetIds: readonly string[]) => {
      return datasetIds.includes(VIRTUAL_ID)
        ? { [VIRTUAL_ID]: makeVirtualRelationDefinition(rawSql) }
        : {};
    },
  );
}

/** Runs the outer query, then marks the virtual table as loaded in DuckDB. */
async function _runQuery(): Promise<void> {
  const mediator = QueryMediatorFactory.create("QueryMediator", {
    state: {
      getQueryDependencies: async (rawSql) => {
        // The virtual dataset's own SQL reads no dataset.
        return rawSql === OUTER_SQL ? [VIRTUAL_ID] : [];
      },
      getDuckDbLeaseDatasetIds: async () => {
        return [VIRTUAL_ID];
      },
      relationCache,
      principalKey: PRINCIPAL_KEY,
    },
  });
  await mediator.runQuery({ rawSql: OUTER_SQL });
  getTableOrViewNamesMock.mockResolvedValue([VIRTUAL_ID]);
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
  getTableOrViewNamesMock.mockResolvedValue([]);
  datasetGetAllMock.mockResolvedValue([
    {
      id: VIRTUAL_ID,
      name: "virtual",
      sourceType: "virtual",
      workspaceId: "workspace-1",
    },
  ]);
  datasetColumnGetAllMock.mockResolvedValue([]);
  localDatasetGetAllMock.mockResolvedValue([]);
  sourceDatasetGetAllMock.mockResolvedValue([]);
  loadColumnReplacementsMock.mockResolvedValue({
    replacementsByDatasetId: {},
    projectionKeyByDatasetId: { [VIRTUAL_ID]: "no-projection" },
  });
  loadParquetMock.mockResolvedValue({});
  runRawQueryMock.mockImplementation(async (_rawSql, options) => {
    return options?.returnType === "parquet"
      ? new Blob(["nested"], { type: MIMEType.APPLICATION_PARQUET })
      : { data: [] };
  });
  _editVirtualSql(SQL_BEFORE_EDIT);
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

    _editVirtualSql(SQL_AFTER_EDIT);
    await _runQuery();

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    // Served from the storage tier: the edited SQL never ran.
    expect(_getAcquiredSql()).toEqual([SQL_BEFORE_EDIT]);
  });

  it("acquires a virtual dataset with its new SQL when the storage tier holds only the old rows", async () => {
    await _runQuery();

    _editVirtualSql(SQL_AFTER_EDIT);
    await _runQuery();

    expect(_getAcquiredSql()).toEqual([SQL_BEFORE_EDIT, SQL_AFTER_EDIT]);
    expect(loadParquetMock).toHaveBeenCalledTimes(2);
  });

  it("acquires with the definition's SQL once, even when the virtual record read disagrees", async () => {
    // The definitions read already holds the edited SQL while the virtual
    // record read acquisition makes is still cached with the old SQL.
    _editVirtualSql(SQL_AFTER_EDIT);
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
});
