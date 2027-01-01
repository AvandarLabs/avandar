/**
 * Executed Node DuckDB proof that an ordinary query over a saved query follows
 * its uploads' locations through both cache tiers, while an unchanged copy is
 * still served without running the saved query again.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireMock,
  resetExecutedLocationRefreshState,
  runWithExecutedNodeDuckDb,
} from "@/clients/__tests__/locationRefresh.executed.mocks";
import {
  createVirtualSourceMediator,
  disconnectCatalog,
  dropQueryableTier,
  makeEditedMatch,
  makeMatch,
  OUTER_QUERY_ID,
  publishLocations,
  QUERY_ID,
  reconnectCatalog,
  removeLocations,
  resetVirtualSourceCatalog,
  saveLocationsOnServer,
  SECOND_UPLOAD_ID,
  setSavedQuerySql,
  UPLOAD_ID,
} from "@/clients/__tests__/locationRefreshVirtualSources.executed.fixtures";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_PRINCIPAL_KEY,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { signInForJobs } from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { invalidateLocatedDatasetQueries } from "@/views/DataManagerApp/FindLocationsModal/invalidateLocatedDatasetQueries/invalidateLocatedDatasetQueries";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { RelationCacheWrite } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { User } from "$/models/User/User";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

type CacheTier = "queryable" | "storage";

const OTHER_USER_ID = "77777777-7777-4777-8777-777777777777" as User.Id;
const LOCATED_ROW = { latitude: 40, longitude: -73 };
const EDITED_ROW = {
  latitude: 41,
  longitude: -74,
  location_match: "placed by hand",
};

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

type SavedQueryRun = Readonly<{
  countSavedQueryRuns: () => number;
  harness: NodeDuckDbHarness;
  read: () => Promise<Array<Record<string, unknown>>>;
  relationCache: InMemoryRelationCache;
}>;

/** Runs `run` with a reader that reaches `datasetId` through one tier. */
async function _withSavedQuery(
  options: Readonly<{
    datasetId: Dataset.Id;
    tier: CacheTier;
    run: (context: SavedQueryRun) => Promise<void>;
  }>,
): Promise<void> {
  await runWithExecutedNodeDuckDb(async ({ harness, relationCache }) => {
    resetVirtualSourceCatalog(harness);
    const runRawQuery = vi.spyOn(harness, "runRawQuery");
    const mediator = await createVirtualSourceMediator({ relationCache });
    await options.run({
      countSavedQueryRuns: () => {
        return runRawQuery.mock.calls.filter(([, queryOptions]) => {
          return queryOptions?.returnType === "parquet";
        }).length;
      },
      harness,
      read: async () => {
        if (options.tier === "storage") {
          await dropQueryableTier(harness);
        }
        const result = await mediator.runQuery({
          rawSql: `SELECT * FROM "${options.datasetId}"`,
        });
        return result.data;
      },
      relationCache,
    });
  });
}

/** Refreshes the upload's views as a finished run does. */
async function _refreshAfterRun(): Promise<void> {
  vi.spyOn(LocationReadScope, "authorizeDatasetRead").mockImplementation(
    async ({ datasetId, workspaceId }) => {
      return LocationReadScope.capture({
        userId: LOCATED_USER_ID,
        workspaceId,
        datasetId,
        platform: "web",
      });
    },
  );
  await invalidateLocatedDatasetQueries(getScopeDependencies().queryClient, {
    datasetId: UPLOAD_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    ticket: await signInForJobs(LOCATED_USER_ID),
  });
}

describe.each(["queryable", "storage"] as const)(
  "a saved query served from a warm %s tier",
  (tier) => {
    it.each([
      ["over an upload", QUERY_ID],
      ["over another saved query", OUTER_QUERY_ID],
    ])(
      "follows added, edited and removed locations %s",
      async (_depth, datasetId) => {
        await _withSavedQuery({
          datasetId,
          tier,
          run: async ({ countSavedQueryRuns, read }) => {
            const before = await read();
            expect(before).toHaveLength(2);
            expect(before[0]).not.toHaveProperty("latitude");
            const runsWhenWarm = countSavedQueryRuns();
            expect(await read()).toEqual(before);
            expect(countSavedQueryRuns()).toBe(runsWhenWarm);

            await publishLocations({
              datasetId: UPLOAD_ID,
              matches: [makeMatch()],
            });
            const located = await read();
            expect(located).toHaveLength(2);
            expect(located[0]).toMatchObject(LOCATED_ROW);
            expect(located[1]).toMatchObject(LOCATED_ROW);
            const runsWhenLocated = countSavedQueryRuns();
            expect(await read()).toEqual(located);
            expect(countSavedQueryRuns()).toBe(runsWhenLocated);

            await publishLocations({
              datasetId: UPLOAD_ID,
              matches: [makeEditedMatch(UPLOAD_ID)],
            });
            const edited = await read();
            expect(edited).toHaveLength(2);
            expect(edited[0]).toMatchObject(EDITED_ROW);
            expect(edited[1]).toMatchObject(EDITED_ROW);

            await removeLocations(UPLOAD_ID);
            expect(await read()).toEqual(before);
            expect(acquireMock).toHaveBeenCalledTimes(1);
          },
        });
      },
    );

    it.each([
      ["over an upload", QUERY_ID],
      ["over another saved query", OUTER_QUERY_ID],
    ])("shows what a run found %s", async (_depth, datasetId) => {
      await _withSavedQuery({
        datasetId,
        tier,
        run: async ({ read }) => {
          const before = await read();
          expect(before[0]).not.toHaveProperty("latitude");

          saveLocationsOnServer({
            datasetId: UPLOAD_ID,
            matches: [makeMatch()],
          });
          await _refreshAfterRun();

          const located = await read();
          expect(located).toHaveLength(2);
          expect(located[0]).toMatchObject(LOCATED_ROW);
          expect(located[1]).toMatchObject(LOCATED_ROW);
        },
      });
    });

    it("follows a second input that gains locations later", async () => {
      await _withSavedQuery({
        datasetId: QUERY_ID,
        tier,
        run: async ({ read }) => {
          setSavedQuerySql(
            `SELECT second.* FROM "${SECOND_UPLOAD_ID}" AS second
             WHERE EXISTS (SELECT 1 FROM "${UPLOAD_ID}")`,
          );
          await publishLocations({
            datasetId: UPLOAD_ID,
            matches: [makeMatch()],
          });
          expect((await read())[0]).not.toHaveProperty("latitude");

          await publishLocations({
            datasetId: SECOND_UPLOAD_ID,
            matches: [makeEditedMatch(SECOND_UPLOAD_ID)],
          });
          const located = await read();
          expect(located).toHaveLength(2);
          expect(located[0]).toMatchObject(EDITED_ROW);
        },
      });
    });

    it("recovers after a failed read without clearing the saved copy", async () => {
      await _withSavedQuery({
        datasetId: OUTER_QUERY_ID,
        tier,
        run: async ({ countSavedQueryRuns, read, relationCache }) => {
          await publishLocations({
            datasetId: UPLOAD_ID,
            matches: [makeMatch()],
          });
          const located = await read();
          const write = vi.spyOn(relationCache, "write");

          disconnectCatalog({ keepsCachedAnswers: false });
          const degraded = await read();
          expect(degraded).toHaveLength(2);
          expect(degraded[0]).not.toHaveProperty("latitude");
          expect(write).not.toHaveBeenCalled();

          await reconnectCatalog();
          const runsWhenDegraded = countSavedQueryRuns();
          expect(await read()).toEqual(located);
          expect(countSavedQueryRuns()).toBe(runsWhenDegraded);
        },
      });
    });

    it("keeps serving a current copy while the catalog cannot be reached", async () => {
      await _withSavedQuery({
        datasetId: OUTER_QUERY_ID,
        tier,
        run: async ({ countSavedQueryRuns, read }) => {
          await publishLocations({
            datasetId: UPLOAD_ID,
            matches: [makeMatch()],
          });
          const located = await read();
          const runsWhenWarm = countSavedQueryRuns();

          disconnectCatalog({ keepsCachedAnswers: true });
          expect(await read()).toEqual(located);
          expect(countSavedQueryRuns()).toBe(runsWhenWarm);
        },
      });
    });

    it("fails with the upload's error while its copy cannot be checked and the file is gone", async () => {
      await _withSavedQuery({
        datasetId: OUTER_QUERY_ID,
        tier,
        run: async ({ harness, read, relationCache }) => {
          const before = await read();
          await relationCache.evict(
            [{ kind: "dataset", id: UPLOAD_ID }],
            LOCATED_PRINCIPAL_KEY,
          );
          await dropQueryableTier(harness, [UPLOAD_ID]);
          acquireMock.mockRejectedValue(new Error("The file is unavailable"));
          disconnectCatalog({ keepsCachedAnswers: false });

          await expect(read()).rejects.toThrow("The file is unavailable");

          await reconnectCatalog();
          expect(await read()).toEqual(before);
        },
      });
    });

    it("does not reuse one person's copy for another", async () => {
      await _withSavedQuery({
        datasetId: QUERY_ID,
        tier,
        run: async ({ harness, read, relationCache }) => {
          await publishLocations({
            datasetId: UPLOAD_ID,
            matches: [makeMatch()],
          });
          await read();
          await removeLocations(UPLOAD_ID);
          LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
          if (tier === "storage") {
            await dropQueryableTier(harness);
          }

          const mediator = await createVirtualSourceMediator({
            relationCache,
            principalKey: `${LOCATED_PRINCIPAL_KEY}-other`,
            userId: OTHER_USER_ID,
          });
          const result = await mediator.runQuery({
            rawSql: `SELECT * FROM "${QUERY_ID}"`,
          });

          expect(result.data[0]).not.toHaveProperty("latitude");
          expect(acquireMock).toHaveBeenCalledTimes(2);
        },
      });
    });
  },
);

it("rebuilds a stored copy that does not say which sources it read", async () => {
  await _withSavedQuery({
    datasetId: QUERY_ID,
    tier: "storage",
    run: async ({ harness, read, relationCache }) => {
      await relationCache.write({
        identity: {
          principal: LOCATED_PRINCIPAL_KEY,
          relation: { kind: "dataset", id: QUERY_ID },
          definition: {
            kind: "virtual_sql",
            text: `SELECT * FROM "${UPLOAD_ID}"`,
          },
          sourceVersion: undefined,
        },
        columns: "all",
        payload: await harness.writeParquetBlobFromSql("SELECT 9 AS row_id"),
        staleAt: undefined,
      });

      const rows = await read();
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({ row_id: 1, city: "Bogota" });
    },
  });
});

/** 10,000 matches, of which the uploads' rows use only `match`. */
function _makeManyMatches(match: GeocodedAddress.T): GeocodedAddress.T[] {
  const others = Array.from({ length: 9_999 }, (_unused, index) => {
    return makeMatch({
      id: `99999999-9999-4999-8999-${String(index).padStart(12, "0")}` as GeocodedAddress.Id,
      addressKey: `${index} other st, bogota`,
      updatedAt: "2026-12-31T12:00:00.000Z",
    });
  });
  return [match, ...others];
}

it("describes 10,000 matches in under 1 KB and still follows an edit to one", async () => {
  await _withSavedQuery({
    datasetId: QUERY_ID,
    tier: "storage",
    run: async ({ countSavedQueryRuns, read, relationCache }) => {
      const write = vi.spyOn(relationCache, "write");
      await publishLocations({
        datasetId: UPLOAD_ID,
        matches: _makeManyMatches(makeMatch()),
      });
      expect((await read())[0]).toMatchObject(LOCATED_ROW);
      // The spy types its calls as `never` for a readonly rest parameter.
      const writes = write.mock.calls.flat() as RelationCacheWrite[];
      const sources = writes.flatMap((stored) => {
        return stored.locationSources ?? [];
      });
      expect(sources).toHaveLength(1);
      expect(JSON.stringify(sources).length).toBeLessThan(1_000);
      const runsWhenLocated = countSavedQueryRuns();
      await read();
      expect(countSavedQueryRuns()).toBe(runsWhenLocated);

      await publishLocations({
        datasetId: UPLOAD_ID,
        matches: _makeManyMatches(makeEditedMatch(UPLOAD_ID)),
      });
      expect((await read())[0]).toMatchObject(EDITED_ROW);
    },
  });
});
