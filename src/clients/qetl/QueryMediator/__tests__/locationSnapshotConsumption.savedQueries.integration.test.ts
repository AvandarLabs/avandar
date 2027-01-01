/**
 * A guarded query over two nested saved queries must not save rows, report
 * sources or leave loaded views from an attempt whose nested location source
 * changed after the nested SQL was accepted.
 */

import "fake-indexeddb/auto";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createLocatedWorkspaceMediator,
  dropTableViewAndFileMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  installTimedLocationQueryClient,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  resetLocatedCoverageTestState,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import {
  ALL_IDS,
  INNER_ID,
  mockSavedQueryCatalog,
  OUTER_ID,
  SAVED_QUERY_IDS,
  SIBLING_ID,
  SOURCE_ID,
  SQL_BY_ID,
} from "@/clients/qetl/QueryMediator/__tests__/locationSnapshotConsumption.savedQueries.fixtures";
import { makeCatalogTestDataset } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaDexie } from "@/db/dexie/AvaDexie";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  RelationCachePort,
  RelationCacheWrite,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { RunQetlQueryOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { QueryClient } from "@tanstack/react-query";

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
let relationCache: RelationCachePort;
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
  const writes = write.mock.calls.flat() as RelationCacheWrite[];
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
  mockSavedQueryCatalog();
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

      expect(await _getWrittenTexts(write)).toEqual([]);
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
    await expect(_runQuery({ assertQueryRelations: vi.fn() })).rejects.toThrow(
      "The engine failed",
    );
    expect(QueryableRelationColumns.getColumns(OUTER_ID)).toBeUndefined();
    expect(loadedTables.has(OUTER_ID)).toBe(false);

    await _runQuery();
    expect(await _readStoredText(OUTER_ID)).toBe("source version 2");
  });
});

describe("a nested source the server refuses while the outer query runs", () => {
  /** Refuses this location request of the source to a mounted reader. */
  async function _refuseSource(
    options: Readonly<{ request: "found" | "settings"; status: 401 | 403 }>,
  ): Promise<void> {
    const { request, status } = options;
    const isFound = request === "found";
    const requestMock = isFound
      ? foundLocationsGetAllByDatasetIdMock
      : locationSettingsGetByDatasetIdMock;
    requestMock.mockRejectedValueOnce(
      Object.assign(new Error("refused"), { status }),
    );
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7 * 60 * 1000);
    await expect(
      isFound
        ? queryClient.fetchQuery(CatalogReads.getFoundLocationsQuery(SOURCE_ID))
        : queryClient.fetchQuery(
            CatalogReads.getGeocodingBindingQuery(SOURCE_ID),
          ),
    ).rejects.toMatchObject({ name: "LocationAuthDeniedError", status });
  }

  beforeEach(() => {
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        return makeCatalogTestDataset({ id });
      },
      assertMembershipFn: async () => {
        return LOCATED_USER_ID;
      },
      assertRelationsFn: async () => {
        return [SOURCE_ID];
      },
    });
  });

  it.each(
    PAUSES.flatMap((pause) => {
      return (["found", "settings"] as const).flatMap((request) => {
        return ([401, 403] as const).map((status) => {
          return { pause, request, status };
        });
      });
    }),
  )(
    "fails the query and keeps none of its rows after $status to the $request request during the $pause",
    async ({ pause, request, status }) => {
      const write = vi.spyOn(relationCache, "write");
      const onLocationSourcesRead = vi.fn();
      const refuse = vi.fn(async () => {
        await _refuseSource({ request, status });
      });
      onPause = { at: pause, run: refuse };

      await expect(
        _runQuery({ returnType: "parquet", onLocationSourcesRead }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });
      await LocationReadScope.flushPendingCleanups();

      expect(refuse).toHaveBeenCalledTimes(1);
      expect(await _getWrittenTexts(write)).toEqual([]);
      expect(onLocationSourcesRead).not.toHaveBeenCalled();
      expect(await _readStoredText(INNER_ID)).toBe("prior rows");
      expect(await _readStoredText(OUTER_ID)).toBe("prior rows");
      expect(QueryableRelationColumns.getColumns(OUTER_ID)).toBeUndefined();
      expect(loadedTables.has(OUTER_ID)).toBe(false);
      expect(loadedTables.has(SOURCE_ID)).toBe(false);
    },
  );
});

describe("saved rows being replaced in browser storage", () => {
  beforeEach(async () => {
    await AvaDexie.DB.RelationCacheEntry.clear();
    await AvaDexie.DB.RelationCachePayload.clear();
    relationCache = DexieRelationCache;
    await _seedPriorPayload(INNER_ID);
    await _seedPriorPayload(OUTER_ID);
  });

  afterAll(async () => {
    await AvaDexie.DB.delete();
  });

  it.each<[string, object, (controller: AbortController) => void]>([
    [
      "access to their source ends",
      { name: "LocationReadScopeError" },
      () => {
        LocationReadScope.revoke(SOURCE_ID);
      },
    ],
    [
      "the reader leaves",
      { message: "The reader left" },
      (controller) => {
        controller.abort(new Error("The reader left"));
      },
    ],
    [
      "their source changes every time",
      { name: "LocationSnapshotObsoleteError" },
      () => {
        void _changeSource();
      },
    ],
  ])(
    "keep the prior rows of both queries when %s",
    async (_change, error, interrupt) => {
      const controller = new AbortController();
      const entries = AvaDexie.DB.RelationCacheEntry;
      const put = entries.put.bind(entries);
      const putSpy = vi.spyOn(entries, "put").mockImplementation((entry) => {
        if (entry.tableName === OUTER_ID) {
          interrupt(controller);
        }
        return put(entry);
      });

      await expect(
        _runQuery({
          requireCompleteLocationSources: true,
          signal: controller.signal,
        }),
      ).rejects.toMatchObject(error);

      expect(putSpy).toHaveBeenCalledWith(
        expect.objectContaining({ tableName: OUTER_ID }),
      );
      expect(await _readStoredText(INNER_ID)).toBe("prior rows");
      expect(await _readStoredText(OUTER_ID)).toBe("prior rows");
    },
  );
});
