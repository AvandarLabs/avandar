/**
 * What a nested saved query stores for offline use when an earlier run of it
 * failed or was cancelled, through the real query session and native DuckDB.
 */
import "fake-indexeddb/auto";
import { i18n } from "@lingui/core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  _dropCachedAnswers,
  _resetPublicationState,
  _withNativeDuckDb,
  harness,
  MIDDLE_ID,
  OUTER_ID,
  SIBLING_ID,
  sqlById,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import {
  FOUND_LOCATION_ID,
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";

const OUTER_SQL = `SELECT row_id, city FROM "${OUTER_ID}"`;
const FAILING_SQL = `SELECT CAST(city AS INTEGER) AS c FROM "${OUTER_ID}"`;
const ALL_STORED = [LOCATED_DATASET_ID, MIDDLE_ID, OUTER_ID].sort();

async function _run(
  options: Readonly<{ rawSql: string; signal?: AbortSignal }>,
): Promise<unknown> {
  const { rawSql, signal } = options;
  return await WorkspaceQuerySession.runQuery({
    workspaceId: LOCATED_WORKSPACE_ID,
    rawSql,
    signal,
  });
}

/** Runs the outer query, cancelling it as DuckDB reaches `cancelledSql`. */
async function _runCancelledAt(cancelledSql: string): Promise<void> {
  const controller = new AbortController();
  mocks.harness.current = {
    ...harness,
    runRawQuery: (async (sql, options) => {
      if (sql === cancelledSql) {
        controller.abort(new Error("left the page"));
        throw controller.signal.reason;
      }
      return await harness.runRawQuery(sql, options);
    }) as typeof harness.runRawQuery,
  };
  await expect(
    _run({ rawSql: OUTER_SQL, signal: controller.signal }),
  ).rejects.toThrow("left the page");
  mocks.harness.current = harness;
}

async function _getStoredIds(): Promise<string[]> {
  const entries = await AvaDexie.DB.RelationCacheEntry.toArray();
  return entries
    .map((entry) => {
      return entry.tableName;
    })
    .sort();
}

/** Runs `rawSql`, failing the one load of `datasetId` into DuckDB. */
async function _runFailingLoadOf(
  options: Readonly<{ datasetId: string; rawSql: string }>,
): Promise<void> {
  const { datasetId, rawSql } = options;
  mocks.harness.current = {
    ...harness,
    loadParquet: (async (loadOptions) => {
      if (loadOptions.tableName === datasetId) {
        throw new Error("engine load failed");
      }
      return await harness.loadParquet(loadOptions);
    }) as typeof harness.loadParquet,
  };
  await expect(_run({ rawSql })).rejects.toThrow("engine load failed");
  mocks.harness.current = harness;
}

/** Every stored copy, without the time it was last read. */
async function _getStoredCopies(): Promise<unknown[]> {
  const entries = await AvaDexie.DB.RelationCacheEntry.toArray();
  return entries.map(({ lastQueriedAt: _, ...entry }) => {
    return entry;
  });
}

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});
beforeEach(_resetPublicationState);
afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

describe("after a failed run of a nested saved query", () => {
  it.each([
    [
      "cancelled at its final SQL",
      () => {
        return _runCancelledAt(OUTER_SQL);
      },
    ],
    [
      "cancelled at the outer saved query's SQL",
      () => {
        return _runCancelledAt(`SELECT * FROM "${MIDDLE_ID}"`);
      },
    ],
    [
      "failed on a value it cannot convert",
      async () => {
        await expect(_run({ rawSql: FAILING_SQL })).rejects.toThrow(
          "Conversion Error",
        );
      },
    ],
  ])("a later success stores every copy when it %s", async (_, fail) => {
    await _withNativeDuckDb(async () => {
      await fail();
      expect(await _getStoredIds()).toEqual([LOCATED_DATASET_ID]);

      await _run({ rawSql: OUTER_SQL });

      expect(await _getStoredIds()).toEqual(ALL_STORED);
    });
  });

  it.each([
    ["another saved query", OUTER_ID, [MIDDLE_ID, OUTER_ID]],
    ["a plain upload", SIBLING_ID, [MIDDLE_ID]],
  ])(
    "a later success stores a saved query read beside %s that failed to load",
    async (_, otherId, savedQueryIds) => {
      await _withNativeDuckDb(async () => {
        sqlById.set(OUTER_ID, `SELECT * FROM "${SIBLING_ID}"`);
        const rawSql = `SELECT m.row_id FROM "${MIDDLE_ID}" m, "${otherId}" o`;
        await _runFailingLoadOf({ datasetId: otherId, rawSql });
        expect(await _getStoredIds()).not.toContain(MIDDLE_ID);

        await _run({ rawSql });

        expect(await _getStoredIds()).toEqual(
          expect.arrayContaining(savedQueryIds),
        );
      });
    },
  );

  it("keeps the rows stored before it", async () => {
    await _withNativeDuckDb(async () => {
      await _run({ rawSql: OUTER_SQL });
      const storedBefore = await _getStoredCopies();
      // A moved location makes the stored copies stale, so they are rebuilt.
      mocks.foundLocations.mockResolvedValue([
        makeFoundLocationForTest({
          id: FOUND_LOCATION_ID,
          addressKey: "123 main st, bogota",
          addressText: "123 Main St, Bogota",
          latitude: 1,
          longitude: 2,
          precision: "address",
          source: "provider",
        }),
      ]);
      _dropCachedAnswers();

      await expect(_run({ rawSql: FAILING_SQL })).rejects.toThrow(
        "Conversion Error",
      );

      expect(await _getStoredCopies()).toEqual(storedBefore);
    });
  });
});
