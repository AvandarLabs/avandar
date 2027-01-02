/**
 * The run state, DuckDB stubs and setup for the saved query tests whose nested
 * location source changes during a run.
 */

import "fake-indexeddb/auto";
import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import {
  LOCATED_PRINCIPAL_KEY,
  makeFoundLocationForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createLocatedWorkspaceMediator,
  dropTableViewAndFileMock,
  foundLocationsGetAllByDatasetIdMock,
  getTableOrViewNamesMock,
  installTimedLocationQueryClient,
  loadParquetMock,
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
import { captureCatalogTestTicket } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import { createInMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  RelationCachePort,
  RelationCacheWrite,
} from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { DuckDbLoadParquetOptions } from "@/clients/DuckDbClient/duckDbClientOperations";
import type { LocationSnapshotConsumptionProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { RunQetlQueryOptions } from "@/clients/qetl/QueryMediator/QueryMediator.types";

/** How long the location query client answers from its cache. */
const LOCATION_STALE_MS = 6 * 60 * 1000;
const FINAL_SQL = `SELECT * FROM "${OUTER_ID}", "${SIBLING_ID}"`;

/** The ways a caller asks for its relations to be checked. */
export const GUARDS = [
  ["an assertion alone", { assertQueryRelations: vi.fn() }],
  ["completeness alone", { requireCompleteLocationSources: true }],
  [
    "both",
    { assertQueryRelations: vi.fn(), requireCompleteLocationSources: true },
  ],
] as const;
/** The steps of the outer query a test can pause at. */
export const PAUSES = ["outer load", "final SQL"] as const;
const RETURN_TYPES = ["js", "parquet"] as const;
/** Every guard, pause and return type together. */
export const CASES = GUARDS.flatMap(([guardName, guard]) => {
  return PAUSES.flatMap((pause) => {
    return RETURN_TYPES.map((returnType) => {
      return { guardName, guard, pause, returnType };
    });
  });
});

type SavedQueryRun = {
  /** The tables DuckDB holds. */
  loadedTables: Set<string>;
  /** The query client the location reads are cached in. */
  queryClient: QueryClient;
  /** The storage tier the saved queries are kept in. */
  relationCache: RelationCachePort;
  /** Counts source changes, so each payload names the rows it was read from. */
  sourceVersion: number;
  /** Runs once the named step of the outer query is under way. */
  onPause: Readonly<{ at: string; run: () => Promise<void> }> | undefined;
};

/** The state of the running test, reset by `setUpSavedQueryRun`. */
export const savedQueryRun: SavedQueryRun = {
  loadedTables: new Set(),
  queryClient: new QueryClient(),
  relationCache: createInMemoryRelationCache(),
  sourceVersion: 1,
  onPause: undefined,
};

async function _pauseAt(step: (typeof PAUSES)[number]): Promise<void> {
  if (savedQueryRun.onPause?.at === step) {
    const { run } = savedQueryRun.onPause;
    savedQueryRun.onPause = undefined;
    await run();
  }
}

/** Gives the source new rows and drops what was read before. */
export async function changeSource(): Promise<void> {
  savedQueryRun.sourceVersion += 1;
  foundLocationsGetAllByDatasetIdMock.mockResolvedValue([
    makeFoundLocationForTest({
      latitude: 40 + savedQueryRun.sourceVersion,
      updatedAt: `2026-12-2${savedQueryRun.sourceVersion}T12:00:00.000Z`,
    }),
  ]);
  await savedQueryRun.queryClient.invalidateQueries({
    queryKey: ["GeocodedAddressClient"],
  });
}

/** Has the server answer each request with a new copy of one match. */
export function serveMatch(
  match: Parameters<typeof makeFoundLocationForTest>[0] = {},
): void {
  foundLocationsGetAllByDatasetIdMock.mockImplementation(async () => {
    return [makeFoundLocationForTest(match)];
  });
}

async function _readSourceProof(): Promise<LocationSnapshotConsumptionProof> {
  const ticket = captureCatalogTestTicket(SOURCE_ID);
  const { binding } = await CatalogReads.readGeocodingBindingWithProof(ticket);
  const { proof } = await CatalogReads.readFoundLocationsWithProof(
    ticket,
    binding,
  );
  if (proof === undefined) {
    throw new Error("The source has no location settings");
  }
  return proof;
}

/**
 * Reads the source again once its rows expire, without invalidating them.
 * Returns whether the rows read before are still current.
 */
export async function rereadSourceAtExpiry(): Promise<boolean> {
  const priorProof = await _readSourceProof();
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + LOCATION_STALE_MS);
  await _readSourceProof();
  return LocationSnapshots.isConsumptionProofCurrent(priorProof);
}

function _mockDuckDb(): void {
  getTableOrViewNamesMock.mockImplementation(async () => {
    return [...savedQueryRun.loadedTables];
  });
  dropTableViewAndFileMock.mockImplementation(
    async ({ tableOrViewName }: Readonly<{ tableOrViewName: string }>) => {
      savedQueryRun.loadedTables.delete(tableOrViewName);
    },
  );
  loadParquetMock.mockImplementation(
    async ({ locationJoin, tableName }: DuckDbLoadParquetOptions) => {
      savedQueryRun.loadedTables.add(tableName);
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
      const payload = new Blob([
        `source version ${savedQueryRun.sourceVersion}`,
      ]);
      if (sql === FINAL_SQL) {
        await _pauseAt("final SQL");
      }
      return options?.returnType === "parquet" ? payload : { data: [] };
    },
  );
}

/** Stores earlier rows for one saved query. */
export async function seedPriorPayload(datasetId: Dataset.Id): Promise<void> {
  await savedQueryRun.relationCache.write({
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

/** The text of the rows stored for one saved query. */
export async function readStoredText(
  datasetId: Dataset.Id,
): Promise<string | undefined> {
  const { hits } = await savedQueryRun.relationCache.probe([
    {
      principal: LOCATED_PRINCIPAL_KEY,
      relation: { kind: "dataset", id: datasetId },
      definition: { kind: "virtual_sql", text: SQL_BY_ID.get(datasetId)! },
      sourceVersion: undefined,
      columns: "all",
    },
  ]);
  const payload =
    hits[0] && (await savedQueryRun.relationCache.readPayload(hits[0].entry));
  return await payload?.text();
}

/** The saved-query rows each cache write so far carried. */
export async function getWrittenTexts(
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

/** Runs the outer query through a located workspace mediator. */
export async function runQuery(
  options: Readonly<Partial<RunQetlQueryOptions>> = {},
): Promise<unknown> {
  const mediator = await createLocatedWorkspaceMediator({
    relationCache: savedQueryRun.relationCache,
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

/** Resets the run state and seeds both saved queries for one test. */
export async function setUpSavedQueryRun(): Promise<void> {
  savedQueryRun.relationCache = resetLocatedCoverageTestState();
  savedQueryRun.queryClient = installTimedLocationQueryClient();
  savedQueryRun.loadedTables = new Set([SIBLING_ID]);
  QueryableRelationColumns.remember({
    datasetId: SIBLING_ID,
    columns: "all",
    staleAt: undefined,
  });
  savedQueryRun.sourceVersion = 1;
  savedQueryRun.onPause = undefined;
  mockSavedQueryCatalog();
  _mockDuckDb();
  await seedPriorPayload(INNER_ID);
  await seedPriorPayload(OUTER_ID);
}

/** Releases what one test left behind. */
export async function tearDownSavedQueryRun(): Promise<void> {
  await LocationReadScope.flushPendingCleanups();
  vi.restoreAllMocks();
  savedQueryRun.queryClient.clear();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
}
