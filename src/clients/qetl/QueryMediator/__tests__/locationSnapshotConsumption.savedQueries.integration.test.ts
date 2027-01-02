/**
 * A guarded query over two nested saved queries must not save rows, report
 * sources or leave loaded views from an attempt whose nested location source
 * changed after the nested SQL was accepted.
 */

import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import "fake-indexeddb/auto";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  foundLocationsGetAllByDatasetIdMock,
  loadParquetMock,
  locationSettingsGetByDatasetIdMock,
  runRawQueryMock,
} from "@/clients/qetl/QueryMediator/__tests__/locationColumnsOnLoad.coverage.fixtures";
import {
  INNER_ID,
  OUTER_ID,
  SIBLING_ID,
  SOURCE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/locationSnapshotConsumption.savedQueries.fixtures";
import {
  GUARDS,
  PAUSES,
  CASES,
  changeSource,
  seedPriorPayload,
  readStoredText,
  getWrittenTexts,
  rereadSourceAtExpiry,
  runQuery,
  serveMatch,
  setUpSavedQueryRun,
  tearDownSavedQueryRun,
  savedQueryRun,
} from "@/clients/qetl/QueryMediator/__tests__/locationSnapshotConsumption.savedQueries.run.fixtures";
import { makeCatalogTestDataset } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { DexieRelationCache } from "@/clients/qetl/RelationCache/DexieRelationCache/DexieRelationCache";
import { AvaDexie } from "@/db/dexie/AvaDexie";

beforeEach(setUpSavedQueryRun);

afterEach(tearDownSavedQueryRun);

describe("a nested source that changes after its rows were accepted", () => {
  it.each(CASES)(
    "saves and reports only the retry's $returnType rows under $guardName, changed during the $pause",
    async ({ guard, pause, returnType }) => {
      const write = vi.spyOn(savedQueryRun.relationCache, "write");
      const checks: Array<() => void> = [];
      let textsWhenChanged: string[] | undefined;
      savedQueryRun.onPause = {
        at: pause,
        run: async () => {
          textsWhenChanged = await getWrittenTexts(write);
          await changeSource();
        },
      };

      const result = await runQuery({
        ...guard,
        returnType,
        onLocationSourcesRead: (assertSourcesCurrent) => {
          checks.push(assertSourcesCurrent);
        },
      });

      expect(textsWhenChanged).toEqual([]);
      expect(await getWrittenTexts(write)).toEqual([
        "source version 2",
        "source version 2",
      ]);
      expect(await readStoredText(OUTER_ID)).toBe("source version 2");
      if (returnType === "parquet") {
        expect(await (result as Blob).text()).toBe("source version 2");
      }
      expect(savedQueryRun.loadedTables.has(SIBLING_ID)).toBe(true);
      expect(checks.length).toBeGreaterThan(0);
      checks.forEach((assertSourcesCurrent) => {
        expect(assertSourcesCurrent).not.toThrow();
      });
      await changeSource();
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
      const write = vi.spyOn(savedQueryRun.relationCache, "write");
      const onLocationSourcesRead = vi.fn();
      const controller = new AbortController();
      savedQueryRun.onPause = {
        at: "final SQL",
        run: async () => {
          await changeSource();
          savedQueryRun.onPause = {
            at: "final SQL",
            run: async () => {
              controller.abort(new Error("The reader left"));
            },
          };
        },
      };

      await expect(
        runQuery({
          ...guard,
          onLocationSourcesRead,
          signal: controller.signal,
        }),
      ).rejects.toThrow("The reader left");

      expect(await getWrittenTexts(write)).toEqual([]);
      expect(onLocationSourcesRead).not.toHaveBeenCalled();
      expect(await readStoredText(INNER_ID)).toBe("prior rows");
      expect(await readStoredText(OUTER_ID)).toBe("prior rows");
    },
  );

  it("drops the obsolete attempt's views, so an ordinary query reads again", async () => {
    savedQueryRun.onPause = {
      at: "final SQL",
      run: async () => {
        await changeSource();
        runRawQueryMock.mockRejectedValueOnce(new Error("The engine failed"));
      },
    };
    await expect(runQuery({ assertQueryRelations: vi.fn() })).rejects.toThrow(
      "The engine failed",
    );
    expect(QueryableRelationColumns.getColumns(OUTER_ID)).toBeUndefined();
    expect(savedQueryRun.loadedTables.has(OUTER_ID)).toBe(false);

    await runQuery();
    expect(await readStoredText(OUTER_ID)).toBe("source version 2");
  });
});

describe("a nested source read again once its rows expire during a query", () => {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(
      Date.parse("2026-12-20T12:00:00.000Z"),
    );
    serveMatch();
  });

  /** Changes the match, and checks that rows read before it no longer hold. */
  async function _rereadChangedMatch(): Promise<void> {
    savedQueryRun.sourceVersion += 1;
    serveMatch({ latitude: 42 });
    expect(await rereadSourceAtExpiry()).toBe(false);
  }

  it.each(CASES)(
    "runs the $returnType query and saves its rows once under $guardName when nothing changed by the $pause",
    async ({ guard, pause, returnType }) => {
      const write = vi.spyOn(savedQueryRun.relationCache, "write");
      const checks: Array<() => void> = [];
      let isPriorReadCurrent: boolean | undefined;
      savedQueryRun.onPause = {
        at: pause,
        run: async () => {
          isPriorReadCurrent = await rereadSourceAtExpiry();
        },
      };

      await runQuery({
        ...guard,
        returnType,
        onLocationSourcesRead: (assertSourcesCurrent) => {
          checks.push(assertSourcesCurrent);
        },
      });

      const outerLoads = loadParquetMock.mock.calls.filter(([options]) => {
        return options.tableName === OUTER_ID;
      });
      const finalRuns = runRawQueryMock.mock.calls.filter(([sql]) => {
        return sql.includes(SIBLING_ID);
      });
      expect(outerLoads).toHaveLength(1);
      expect(finalRuns).toHaveLength(1);
      expect(isPriorReadCurrent).toBe(true);
      expect(foundLocationsGetAllByDatasetIdMock).toHaveBeenCalledTimes(2);
      expect(await getWrittenTexts(write)).toEqual([
        "source version 1",
        "source version 1",
      ]);
      expect(checks).toHaveLength(1);
      expect(checks[0]).not.toThrow();
    },
  );

  it.each(GUARDS)(
    "saves only the retry's rows under %s when a match changed",
    async (_guardName, guard) => {
      const write = vi.spyOn(savedQueryRun.relationCache, "write");
      savedQueryRun.onPause = { at: "final SQL", run: _rereadChangedMatch };

      await runQuery(guard);

      expect(await getWrittenTexts(write)).toEqual([
        "source version 2",
        "source version 2",
      ]);
    },
  );

  it.each(GUARDS)(
    "keeps the prior rows under %s when a match changed and the retry is interrupted",
    async (_guardName, guard) => {
      const write = vi.spyOn(savedQueryRun.relationCache, "write");
      const onLocationSourcesRead = vi.fn();
      const controller = new AbortController();
      const interrupt = async () => {
        controller.abort(new Error("The reader left"));
      };
      savedQueryRun.onPause = {
        at: "final SQL",
        run: async () => {
          await _rereadChangedMatch();
          savedQueryRun.onPause = { at: "final SQL", run: interrupt };
        },
      };

      await expect(
        runQuery({
          ...guard,
          onLocationSourcesRead,
          signal: controller.signal,
        }),
      ).rejects.toThrow("The reader left");

      expect(await getWrittenTexts(write)).toEqual([]);
      expect(onLocationSourcesRead).not.toHaveBeenCalled();
      expect(await readStoredText(INNER_ID)).toBe("prior rows");
      expect(await readStoredText(OUTER_ID)).toBe("prior rows");
    },
  );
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
        ? savedQueryRun.queryClient.fetchQuery(
            CatalogReads.getFoundLocationsQuery(SOURCE_ID),
          )
        : savedQueryRun.queryClient.fetchQuery(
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
      const write = vi.spyOn(savedQueryRun.relationCache, "write");
      const onLocationSourcesRead = vi.fn();
      const refuse = vi.fn(async () => {
        await _refuseSource({ request, status });
      });
      savedQueryRun.onPause = { at: pause, run: refuse };

      await expect(
        runQuery({ returnType: "parquet", onLocationSourcesRead }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });
      await LocationReadScope.flushPendingCleanups();

      expect(refuse).toHaveBeenCalledTimes(1);
      expect(await getWrittenTexts(write)).toEqual([]);
      expect(onLocationSourcesRead).not.toHaveBeenCalled();
      expect(await readStoredText(INNER_ID)).toBe("prior rows");
      expect(await readStoredText(OUTER_ID)).toBe("prior rows");
      expect(QueryableRelationColumns.getColumns(OUTER_ID)).toBeUndefined();
      expect(savedQueryRun.loadedTables.has(OUTER_ID)).toBe(false);
      expect(savedQueryRun.loadedTables.has(SOURCE_ID)).toBe(false);
    },
  );
});

describe("saved rows being replaced in browser storage", () => {
  beforeEach(async () => {
    await AvaDexie.DB.RelationCacheEntry.clear();
    await AvaDexie.DB.RelationCachePayload.clear();
    savedQueryRun.relationCache = DexieRelationCache;
    await seedPriorPayload(INNER_ID);
    await seedPriorPayload(OUTER_ID);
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
        void changeSource();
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
        runQuery({
          requireCompleteLocationSources: true,
          signal: controller.signal,
        }),
      ).rejects.toMatchObject(error);

      expect(putSpy).toHaveBeenCalledWith(
        expect.objectContaining({ tableName: OUTER_ID }),
      );
      expect(await readStoredText(INNER_ID)).toBe("prior rows");
      expect(await readStoredText(OUTER_ID)).toBe("prior rows");
    },
  );
});
