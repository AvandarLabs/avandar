/**
 * A guarded query over two nested saved queries must not save rows, report
 * sources or leave loaded views from an attempt whose nested location source
 * changed after the nested SQL was accepted.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_PRINCIPAL_KEY,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createLocatedWorkspaceMediator,
  csvSourceGetAllMock,
  datasetGetAllMock,
  dropTableViewAndFileMock,
  EXTRA_LEASE_DATASET_ID,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  installTimedLocationQueryClient,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  resetLocatedCoverageTestState,
  runRawQueryMock,
  VIRTUAL_LOCATED_DATASET_ID,
  virtualSourceGetAllMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { RunQetlQueryOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { QueryClient } from "@tanstack/react-query";

const SOURCE_ID = LOCATED_DATASET_ID;
const SIBLING_ID = EXTRA_LEASE_DATASET_ID;
const INNER_ID = VIRTUAL_LOCATED_DATASET_ID;
const OUTER_ID = "22222222-2222-4222-8222-222222222266" as Dataset.Id;
const ALL_IDS = [SOURCE_ID, SIBLING_ID, INNER_ID, OUTER_ID];
const SAVED_QUERY_IDS: readonly string[] = [INNER_ID, OUTER_ID];
const SQL_BY_ID = new Map<string, string>([
  [INNER_ID, `SELECT "latitude" FROM "${SOURCE_ID}"`],
  [OUTER_ID, `SELECT * FROM "${INNER_ID}"`],
]);
const FINAL_SQL = `SELECT * FROM "${OUTER_ID}", "${SIBLING_ID}"`;

const GUARDS = [
  ["an assertion alone", { assertQueryRelations: vi.fn() }],
  ["completeness alone", { requireCompleteLocationSources: true }],
  [
    "both",
    { assertQueryRelations: vi.fn(), requireCompleteLocationSources: true },
  ],
] as const;
const PAUSES = ["outer load", "final SQL"] as const;
const RETURN_TYPES = ["js", "parquet"] as const;
const CASES = GUARDS.flatMap(([guardName, guard]) => {
  return PAUSES.flatMap((pause) => {
    return RETURN_TYPES.map((returnType) => {
      return { guardName, guard, pause, returnType };
    });
  });
});

let loadedTables: Set<string>;
let queryClient: QueryClient;
let relationCache: InMemoryRelationCache;
/** Counts source changes, so each payload names the rows it was read from. */
let sourceVersion: number;
/** Runs once the named step of the outer query is under way. */
let onPause: Readonly<{ at: string; run: () => Promise<void> }> | undefined;

async function _pauseAt(step: (typeof PAUSES)[number]): Promise<void> {
  if (onPause?.at === step) {
    const { run } = onPause;
    onPause = undefined;
    await run();
  }
}

async function _changeSource(): Promise<void> {
  sourceVersion += 1;
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
    makeFoundLocationForTest({
      latitude: 40 + sourceVersion,
      updatedAt: `2026-12-2${sourceVersion}T12:00:00.000Z`,
    }),
  ]);
  await queryClient.invalidateQueries({
    queryKey: ["GeocodedAddressClient"],
  });
}

function _mockDatasetCatalog(): void {
  const getIds = (filters: unknown): string[] => {
    const text = JSON.stringify(filters ?? {});
    return ALL_IDS.filter((id) => {
      return text.includes(id);
    });
  };
  datasetGetAllMock.mockImplementation(async (filters: unknown) => {
    return getIds(filters).map((id) => {
      return {
        id,
        name: "dataset",
        sourceType: SAVED_QUERY_IDS.includes(id) ? "virtual" : "csv_file",
        workspaceId: LOCATED_WORKSPACE_ID,
      };
    });
  });
  csvSourceGetAllMock.mockImplementation(async (filters: unknown) => {
    return getIds(filters).map((datasetId) => {
      return { datasetId };
    });
  });
  virtualSourceGetAllMock.mockImplementation(async (filters: unknown) => {
    return getIds(filters).flatMap((datasetId) => {
      const rawSql = SQL_BY_ID.get(datasetId);
      return rawSql === undefined ? [] : [{ datasetId, rawSql }];
    });
  });
  locationSettingsGetByDatasetIdMock.mockImplementation(
    async ({ datasetId }: Readonly<{ datasetId: string }>) => {
      return datasetId === SOURCE_ID
        ? makeLocationSettingsForTest()
        : undefined;
    },
  );
}

function _mockDuckDb(): void {
  getTableOrViewNamesMock.mockImplementation(async () => {
    return [...loadedTables];
  });
  dropTableViewAndFileMock.mockImplementation(
    async ({ tableOrViewName }: Readonly<{ tableOrViewName: string }>) => {
      loadedTables.delete(tableOrViewName);
    },
  );
  loadParquetMock.mockImplementation(
    async ({ locationJoin, tableName }: DuckDbLoadParquetOptions) => {
      loadedTables.add(tableName);
      if (tableName === OUTER_ID) {
        await _pauseAt("outer load");
      }
      return {
        locationLoadStatus: locationJoin === undefined ? "none" : "joined",
      };
    },
  );
  runRawQueryMock.mockImplementation(
    async (sql: string, options?: Readonly<{ returnType?: string }>) => {
      const payload = new Blob([`source version ${sourceVersion}`]);
      if (sql === FINAL_SQL) {
        await _pauseAt("final SQL");
      }
      return options?.returnType === "parquet" ? payload : { data: [] };
    },
  );
}

async function _seedPriorPayload(datasetId: Dataset.Id): Promise<void> {
  await relationCache.write({
    identity: {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: datasetId },
      definition: { kind: "virtual_sql", text: SQL_BY_ID.get(datasetId)! },
      sourceVersion: undefined,
    },
    columns: "all",
    payload: new Blob(["prior rows"]),
    staleAt: undefined,
  });
}

async function _readStoredText(
  datasetId: Dataset.Id,
): Promise<string | undefined> {
  const { hits } = await relationCache.probe([
    {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: datasetId },
      definition: { kind: "virtual_sql", text: SQL_BY_ID.get(datasetId)! },
      sourceVersion: undefined,
      columns: "all",
    },
  ]);
  const payload = hits[0] && (await relationCache.readPayload(hits[0].entry));
  return await payload?.text();
}

/** The saved-query rows each cache write so far carried. */
async function _getWrittenTexts(
  write: Readonly<{ mock: Readonly<{ calls: readonly unknown[][] }> }>,
): Promise<string[]> {
  const writes = write.mock.calls.map(([options]) => {
    return options as Parameters<InMemoryRelationCache["write"]>[0];
  });
  return await Promise.all(
    writes
      .filter(({ identity }) => {
        return SAVED_QUERY_IDS.includes(identity.relation.id);
      })
      .map(({ payload }) => {
        return payload.text();
      }),
  );
}

async function _runQuery(
  options: Readonly<Partial<RunQetlQueryOptions>> = {},
): Promise<unknown> {
  const mediator = await createLocatedWorkspaceMediator({
    relationCache,
    getQueryDependencies: async (rawSql) => {
      return ALL_IDS.filter((id) => {
        return rawSql.includes(id);
      });
    },
    getDuckDbLeaseDatasetIds: async () => {
      return ALL_IDS;
    },
    planConceptRelations: async () => {
      return [];
    },
  });
  return await mediator.runQuery({
    rawSql: FINAL_SQL,
    ...options,
  } as Parameters<typeof mediator.runQuery>[0]);
}

beforeEach(async () => {
  relationCache = resetLocatedCoverageTestState();
  queryClient = installTimedLocationQueryClient();
  loadedTables = new Set([SIBLING_ID]);
  QueryableRelationColumns.remember({
    datasetId: SIBLING_ID,
    columns: "all",
    staleAt: undefined,
  });
  sourceVersion = 1;
  onPause = undefined;
  _mockDatasetCatalog();
  _mockDuckDb();
  await _seedPriorPayload(INNER_ID);
  await _seedPriorPayload(OUTER_ID);
});

afterEach(async () => {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  queryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("a nested source that changes after its rows were accepted", () => {
  it.each(CASES)(
    "saves and reports only the retry's $returnType rows under $guardName, changed during the $pause",
    async ({ guard, pause, returnType }) => {
      const write = vi.spyOn(relationCache, "write");
      const checks: Array<() => void> = [];
      let textsWhenChanged: string[] | undefined;
      onPause = {
        at: pause,
        run: async () => {
          textsWhenChanged = await _getWrittenTexts(write);
          await _changeSource();
        },
      };

      const result = await _runQuery({
        ...guard,
        returnType,
        onLocationSourcesRead: (assertSourcesCurrent) => {
          checks.push(assertSourcesCurrent);
        },
      });

      expect(textsWhenChanged).toEqual([]);
      expect(await _getWrittenTexts(write)).toEqual([
        "source version 2",
        "source version 2",
      ]);
      expect(await _readStoredText(OUTER_ID)).toBe("source version 2");
      if (returnType === "parquet") {
        expect(await (result as Blob).text()).toBe("source version 2");
      }
      expect(loadedTables.has(SIBLING_ID)).toBe(true);
      expect(checks.length).toBeGreaterThan(0);
      checks.forEach((assertSourcesCurrent) => {
        expect(assertSourcesCurrent).not.toThrow();
      });
      await _changeSource();
      expect(() => {
        checks.forEach((assertSourcesCurrent) => {
          assertSourcesCurrent();
        });
      }).toThrow("Location snapshot became obsolete");
    },
  );

  it.each(GUARDS)(
    "keeps the prior rows when the retry is interrupted under %s",
    async (_guardName, guard) => {
      const write = vi.spyOn(relationCache, "write");
      const onLocationSourcesRead = vi.fn();
      const controller = new AbortController();
      onPause = {
        at: "final SQL",
        run: async () => {
          await _changeSource();
          onPause = {
            at: "final SQL",
            run: async () => {
              controller.abort(new Error("The reader left"));
            },
          };
        },
      };

      await expect(
        _runQuery({
          ...guard,
          onLocationSourcesRead,
          signal: controller.signal,
        }),
      ).rejects.toThrow("The reader left");

      expect(write).not.toHaveBeenCalled();
      expect(onLocationSourcesRead).not.toHaveBeenCalled();
      expect(await _readStoredText(INNER_ID)).toBe("prior rows");
      expect(await _readStoredText(OUTER_ID)).toBe("prior rows");
    },
  );

  it("drops the obsolete attempt's views, so an ordinary query reads again", async () => {
    onPause = {
      at: "final SQL",
      run: async () => {
        await _changeSource();
        runRawQueryMock.mockRejectedValueOnce(new Error("The engine failed"));
      },
    };
    await expect(
      _runQuery({ assertQueryRelations: vi.fn() }),
    ).rejects.toThrow("The engine failed");
    expect(QueryableRelationColumns.getColumns(OUTER_ID)).toBeUndefined();
    expect(loadedTables.has(OUTER_ID)).toBe(false);

    await _runQuery();
    expect(await _readStoredText(OUTER_ID)).toBe("source version 2");
  });
});

it("keeps the prior rows when a source is revoked while they are replaced", async () => {
  const write = relationCache.write.bind(relationCache);
  vi.spyOn(relationCache, "write").mockImplementation(async (options) => {
    if (options.identity.relation.id === OUTER_ID) {
      LocationReadScope.revoke(SOURCE_ID);
    }
    await write(options);
  });

  await expect(
    _runQuery({ requireCompleteLocationSources: true }),
  ).rejects.toMatchObject({ name: "LocationReadScopeError" });

  expect(await _readStoredText(OUTER_ID)).toBe("prior rows");
});
