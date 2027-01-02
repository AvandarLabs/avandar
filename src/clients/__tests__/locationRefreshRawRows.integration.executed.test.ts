/**
 * Executed Node DuckDB proof that a failed, aborted or retried query keeps the
 * upload rows it read, and that a saved query reloading a shared upload keeps
 * the columns the query around it still reads.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireMock,
  resetExecutedLocationRefreshState,
  runWithExecutedNodeDuckDb,
} from "@/clients/__tests__/locationRefresh.executed.mocks";
import {
  createVirtualSourceMediator,
  dropQueryableTier,
  editMatches,
  makeEditedMatch,
  makeMatch,
  publishLocations,
  QUERY_ID,
  resetVirtualSourceCatalog,
  SECOND_UPLOAD_ID,
  setSavedQuerySql,
  UPLOAD_ID,
} from "@/clients/__tests__/locationRefreshVirtualSources.executed.fixtures";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import { LOCATED_PRINCIPAL_KEY } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { RelationCacheWrite } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { User } from "$/models/User/User";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const OTHER_USER_ID = "77777777-7777-4777-8777-777777777777" as User.Id;

// Columns are qualified by dataset id, so each query asks for only the ones it
// names. The saved query and the queries around it name different ones.
const SAVED_SQL = `SELECT "${UPLOAD_ID}"."city" FROM "${UPLOAD_ID}"`;
const UPLOAD_SQL = `SELECT "${UPLOAD_ID}"."street" FROM "${UPLOAD_ID}"`;
const JOIN_SQL = `SELECT "${UPLOAD_ID}"."street", "${QUERY_ID}"."city"
  FROM "${UPLOAD_ID}" CROSS JOIN "${QUERY_ID}"`;
const LOCATED_JOIN_SQL = `SELECT "${UPLOAD_ID}"."street", "${QUERY_ID}"."city",
    "${SECOND_UPLOAD_ID}"."latitude"
  FROM "${UPLOAD_ID}" CROSS JOIN "${QUERY_ID}" CROSS JOIN "${SECOND_UPLOAD_ID}"`;
const JOINED_ROW = { street: "123 Main St", city: "Bogota" };
const UPLOAD_KEY = `${LOCATED_PRINCIPAL_KEY}||${UPLOAD_ID}`;

type QueryRun = Readonly<{
  harness: NodeDuckDbHarness;
  /** Runs `step` once, when the final SQL `rawSql` has been sent. */
  onFinalSql: (rawSql: string, step: () => Promise<void>) => void;
  read: (
    rawSql: string,
    signal?: AbortSignal,
  ) => Promise<Array<Record<string, unknown>>>;
  relationCache: InMemoryRelationCache;
}>;

/** Interrupts one run of a query whose relations are already loaded. */
function _makeFinalSqlHook(harness: NodeDuckDbHarness): QueryRun["onFinalSql"] {
  const { runRawQuery } = harness;
  const pending: {
    current?: Readonly<{ rawSql: string; step: () => Promise<void> }>;
  } = {};
  vi.spyOn(harness, "runRawQuery").mockImplementation(async (sql, options) => {
    if (pending.current?.rawSql === sql) {
      const { step } = pending.current;
      pending.current = undefined;
      await step();
    }
    return await runRawQuery(sql, options);
  });
  return (rawSql, step) => {
    pending.current = { rawSql, step };
  };
}

async function _withUploads(
  run: (context: QueryRun) => Promise<void>,
): Promise<void> {
  await runWithExecutedNodeDuckDb(async ({ harness, relationCache }) => {
    resetVirtualSourceCatalog(harness);
    setSavedQuerySql(SAVED_SQL);
    const mediator = await createVirtualSourceMediator({ relationCache });
    await run({
      harness,
      onFinalSql: _makeFinalSqlHook(harness),
      read: async (rawSql, signal) => {
        return (await mediator.runQuery({ rawSql, signal })).data;
      },
      relationCache,
    });
  });
}

async function _failTheEngine(): Promise<void> {
  throw new Error("The engine failed");
}

beforeEach(() => {
  resetExecutedLocationRefreshState();
  vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
});

afterEach(() => {
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("an upload read by a query that does not succeed", () => {
  it("is not read again when only another dataset's locations change", async () => {
    await _withUploads(async ({ onFinalSql, read }) => {
      await publishLocations({
        datasetId: SECOND_UPLOAD_ID,
        matches: [makeMatch({ datasetId: SECOND_UPLOAD_ID })],
      });
      let readsWhenChanged: number | undefined;
      onFinalSql(LOCATED_JOIN_SQL, async () => {
        readsWhenChanged = acquireMock.mock.calls.length;
        await editMatches({
          datasetId: SECOND_UPLOAD_ID,
          matches: [makeEditedMatch(SECOND_UPLOAD_ID)],
        });
      });

      const rows = await read(LOCATED_JOIN_SQL);

      expect(rows[0]).toMatchObject({ ...JOINED_ROW, latitude: 41 });
      expect(readsWhenChanged).toBeGreaterThan(0);
      expect(acquireMock).toHaveBeenCalledTimes(readsWhenChanged!);
    });
  });

  it("can be joined to a saved query over it after a failure", async () => {
    await _withUploads(async ({ onFinalSql, read }) => {
      onFinalSql(UPLOAD_SQL, _failTheEngine);
      await expect(read(UPLOAD_SQL)).rejects.toThrow("The engine failed");

      expect((await read(JOIN_SQL))[0]).toMatchObject(JOINED_ROW);
    });
  });

  it("is stored after a failure, so its file is read once", async () => {
    await _withUploads(async ({ harness, onFinalSql, read, relationCache }) => {
      onFinalSql(UPLOAD_SQL, _failTheEngine);
      await expect(read(UPLOAD_SQL)).rejects.toThrow("The engine failed");
      await read(UPLOAD_SQL);
      await read(UPLOAD_SQL);
      await read(UPLOAD_SQL);
      expect(relationCache.storedKeys()).toEqual([UPLOAD_KEY]);

      await dropQueryableTier(harness);
      expect(await read(UPLOAD_SQL)).toHaveLength(2);
      expect(acquireMock).toHaveBeenCalledTimes(1);
    });
  });

  it("is stored after an abort", async () => {
    await _withUploads(async ({ onFinalSql, read, relationCache }) => {
      const controller = new AbortController();
      onFinalSql(UPLOAD_SQL, async () => {
        controller.abort(new Error("The reader left"));
        controller.signal.throwIfAborted();
      });
      await expect(read(UPLOAD_SQL, controller.signal)).rejects.toThrow(
        "The reader left",
      );

      await read(UPLOAD_SQL);
      expect(relationCache.storedKeys()).toEqual([UPLOAD_KEY]);
      expect(acquireMock).toHaveBeenCalledTimes(1);
    });
  });
});

it("keeps a shared upload's loaded columns when its rows cannot be stored", async () => {
  await _withUploads(async ({ read, relationCache }) => {
    vi.spyOn(relationCache, "write").mockRejectedValue(
      new Error("The browser storage is full"),
    );
    await read(UPLOAD_SQL);

    expect((await read(JOIN_SQL))[0]).toMatchObject(JOINED_ROW);
  });
});

it.each<[string, () => void]>([
  [
    "access to the upload ends",
    () => {
      LocationReadScope.revoke(UPLOAD_ID);
    },
  ],
  [
    "the reader signs out",
    () => {
      LocationReadScope.onAuthChange("SIGNED_OUT", null);
    },
  ],
  [
    "another account signs in",
    () => {
      LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    },
  ],
])("stores no upload rows when %s as they are stored", async (_change, end) => {
  await _withUploads(async ({ read, relationCache }) => {
    const { write } = relationCache;
    const writeSpy = vi
      .spyOn(relationCache, "write")
      .mockImplementation(async (...writes: readonly RelationCacheWrite[]) => {
        end();
        await write(...writes);
      });

    await expect(read(UPLOAD_SQL)).rejects.toMatchObject({
      name: "LocationReadScopeError",
    });
    expect(writeSpy).toHaveBeenCalledTimes(1);
    expect(relationCache.storedKeys()).toEqual([]);
  });
});
