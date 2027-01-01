/**
 * Integration tests verifying scoped header checks on cold unknown location
 * settings and untouched confirmed-unbound loads through `QueryMediator` and
 * `loadParquetIntoDuckDb`.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { loadParquetIntoDuckDb } from "@/clients/DuckDbClient/duckDbParquetLoad";
import { ParquetLoadContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  ACQUIRED_PARQUET_BLOB,
  createLocatedWorkspaceMediator,
  datasetColumnGetAllMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  resetLocatedCoverageTestState,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetDuckDbLease } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import type {
  DuckDbClientOperations,
  DuckDbLoadParquetOptions,
} from "@/clients/DuckDbClient/duckDbClientOperations";
import type { ParquetLoadCheckContext } from "@/clients/DuckDbClient/ParquetLoadContext/ParquetLoadContext";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { ILogger } from "@avandar/logger";

vi.mock("@/clients/DuckDbClient/duckDbFileRegistry", () => {
  return {
    registerCsvFile: vi.fn(async () => {}),
    registerParquetFile: vi.fn(async () => {}),
  };
});

let relationCache: InMemoryRelationCache;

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

function _installRealParquetLoader(storedHeaders: readonly string[]): {
  innerRunRawQuery: ReturnType<typeof vi.fn>;
  observedContexts: Array<ParquetLoadCheckContext | undefined>;
  observedOptionKeys: string[][];
} {
  const observedContexts: Array<ParquetLoadCheckContext | undefined> = [];
  const observedOptionKeys: string[][] = [];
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
      const lease = options.datasetDuckDbLease as DatasetDuckDbLease;
      observedOptionKeys.push(Object.keys(options).sort());
      observedContexts.push(
        ParquetLoadContext.get({
          datasetDuckDbLease: lease,
          tableName: options.tableName,
        }),
      );
      return await loadParquetIntoDuckDb({
        ...options,
        client: fakeDuckDb,
        datasetDuckDbLease: lease,
      });
    },
  );
  return { innerRunRawQuery, observedContexts, observedOptionKeys };
}

beforeEach(async () => {
  relationCache = resetLocatedCoverageTestState();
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
});

afterEach(() => {
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("QueryMediator cold unknown settings vs confirmed unbound loads", () => {
  it("checks stored headers via scoped context on cold unknown settings while keeping the four original load keys", async () => {
    locationSettingsGetByDatasetIdMock.mockRejectedValue(
      new Error("settings outage"),
    );
    datasetColumnGetAllMock.mockResolvedValue(
      makeLocatedColumnsForTest({
        street: { originalName: "street", name: "street_name" },
        latitude: { originalName: "latitude", name: "lat_renamed" },
      }),
    );
    const { innerRunRawQuery, observedContexts, observedOptionKeys } =
      _installRealParquetLoader(["street", "city"]);
    runRawQueryMock.mockResolvedValue({
      data: [{ street_name: "221B Baker St" }],
    });
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const result = await mediator.runQuery({
      rawSql: `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(result).toEqual({ data: [{ street_name: "221B Baker St" }] });
    expect(locationSettingsGetByDatasetIdMock).toHaveBeenCalledTimes(1);
    expect(observedOptionKeys).toEqual([
      ["blob", "columnReplacements", "datasetDuckDbLease", "tableName"],
    ]);
    expect(observedContexts).toEqual([{ checkStoredHeaders: true }]);
    const usedLease = loadParquetMock.mock.calls[0]?.[0]
      ?.datasetDuckDbLease as DatasetDuckDbLease;
    expect(
      ParquetLoadContext.get({
        datasetDuckDbLease: usedLease,
        tableName: LOCATED_DATASET_ID,
      }),
    ).toBeUndefined();
    expect(
      innerRunRawQuery.mock.calls.some((call) => {
        return String(call[0]).startsWith(
          `DESCRIBE SELECT * FROM read_parquet('${LOCATED_DATASET_ID}')`,
        );
      }),
    ).toBe(true);
    const renderedSql = innerRunRawQuery.mock.calls
      .map((call) => {
        return JSON.stringify(call);
      })
      .join("\n");
    expect(renderedSql).toContain("street_name");
    expect(renderedSql).not.toContain("lat_renamed");
  });

  it("leaves confirmed-unbound loads untouched with no scoped context and no read_parquet DESCRIBE", async () => {
    locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
    datasetColumnGetAllMock.mockResolvedValue(
      makeLocatedColumnsForTest({
        street: { originalName: "street", name: "street_name" },
      }).slice(0, 2),
    );
    const { innerRunRawQuery, observedContexts, observedOptionKeys } =
      _installRealParquetLoader(["street", "city"]);
    runRawQueryMock.mockResolvedValue({
      data: [{ street_name: "221B Baker St" }],
    });
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const result = await mediator.runQuery({
      rawSql: `SELECT "street_name" FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(result).toEqual({ data: [{ street_name: "221B Baker St" }] });
    expect(locationSettingsGetByDatasetIdMock).toHaveBeenCalledTimes(1);
    expect(observedOptionKeys).toEqual([
      ["blob", "columnReplacements", "datasetDuckDbLease", "tableName"],
    ]);
    expect(observedContexts).toEqual([undefined]);
    expect(
      innerRunRawQuery.mock.calls.some((call) => {
        return String(call[0]).startsWith(
          "DESCRIBE SELECT * FROM read_parquet",
        );
      }),
    ).toBe(false);
  });

  it("narrows absent drifted renamed columns on wide loads when found rows fail with unread-rows and recovers when found rows succeed", async () => {
    foundLocationsGetAllByDatasetIdMock.mockRejectedValueOnce(
      new Error("found rows outage"),
    );
    datasetColumnGetAllMock.mockResolvedValue([
      ...makeLocatedColumnsForTest({
        street: { originalName: "street", name: "street_name" },
      }),
      makeLocatedColumnForTest({
        id: "33333333-3333-4333-8333-333333333308" as DatasetColumn.Id,
        originalName: "missing_original",
        name: "drifted_alias",
        columnIdx: 5,
      }),
    ]);
    const { innerRunRawQuery, observedContexts } = _installRealParquetLoader([
      "street",
      "city",
    ]);
    runRawQueryMock.mockResolvedValue({
      data: [{ street_name: "221B Baker St" }],
    });
    const mediator = await createLocatedWorkspaceMediator({
      relationCache,
      getQueryDependencies: async () => {
        return [LOCATED_DATASET_ID];
      },
    });

    const firstResult = await mediator.runQuery({
      rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(firstResult).toEqual({ data: [{ street_name: "221B Baker St" }] });
    expect(observedContexts).toEqual([{ checkStoredHeaders: true }]);
    expect(
      innerRunRawQuery.mock.calls.some((call) => {
        return String(call[0]).startsWith(
          `DESCRIBE SELECT * FROM read_parquet('${LOCATED_DATASET_ID}')`,
        );
      }),
    ).toBe(true);
    const renderedSql = innerRunRawQuery.mock.calls
      .map((call) => {
        return JSON.stringify(call);
      })
      .join("\n");
    expect(renderedSql).not.toContain("missing_original");
    expect(renderedSql).not.toContain("drifted_alias");
    expect(loadParquetMock.mock.calls[0]?.[0]).not.toHaveProperty(
      "locationJoin",
    );

    foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
      makeFoundLocationForTest(),
    ]);
    await AvaQueryClient.invalidateQueries();
    getTableOrViewNamesMock.mockResolvedValue([LOCATED_DATASET_ID]);
    await mediator.runQuery({
      rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
    });

    expect(loadParquetMock).toHaveBeenCalledTimes(2);
    expect(loadParquetMock.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({
        locationJoin: expect.objectContaining({ lookupRowCount: 1 }),
      }),
    );
  });
});
