/**
 * Executed Node DuckDB integration proof that a browser reconnect runs a query
 * once on a dataset without location settings, even after an earlier event
 * advanced that dataset's snapshot epochs, while a joined dataset is still
 * retired.
 */

import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acquireMock,
  BASE_TTL_MS,
  buildLocationRowsSql,
  createExecutedLocationMediator,
  KNOWN_ROW_SQL,
  locationSettingsGetByDatasetIdMock,
  resetExecutedLocationRefreshState,
  runWithExecutedNodeDuckDb,
} from "@/clients/__tests__/locationRefresh.executed.mocks";
import { resetTrackedLocationLookupsForTest } from "@/clients/DuckDbClient/locationLookupLifecycle/locationLookupLifecycle";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { NodeDuckDbHarness } from "@/clients/__tests__/locationRefresh.executed.fixtures";
import type { InMemoryRelationCache } from "@/clients/qetl/RelationCache/__tests__/createInMemoryRelationCache";

const SELECT_ALL_SQL = `SELECT * FROM "${LOCATED_DATASET_ID}"`;
const ORDINARY_ROW = { row_id: 1, street: "123 Main St", city: "Bogota" };

let locationQueryClient: QueryClient;
let activeHarness: NodeDuckDbHarness;

type Load = () => Promise<ReadonlyArray<Readonly<Record<string, unknown>>>>;

function _captureTicket() {
  return LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: LOCATED_WORKSPACE_ID,
    datasetId: LOCATED_DATASET_ID,
    platform: "web",
  });
}

async function _createLoad(
  options: Readonly<{
    harness: NodeDuckDbHarness;
    relationCache: InMemoryRelationCache;
  }>,
): Promise<Load> {
  activeHarness = options.harness;
  acquireMock.mockResolvedValue({
    ref: { kind: "dataset", id: LOCATED_DATASET_ID },
    parquetBlob: await options.harness.writeParquetBlobFromSql(
      buildLocationRowsSql([KNOWN_ROW_SQL]),
    ),
    sourceVersion: undefined,
    maxAgeMs: BASE_TTL_MS,
  });
  return async () => {
    const mediator = await createExecutedLocationMediator(
      options.relationCache,
    );
    return (await mediator.runQuery({ rawSql: SELECT_ALL_SQL })).data;
  };
}

const HISTORIES: ReadonlyArray<
  readonly [name: string, history: (load: Load) => Promise<void>]
> = [
  [
    "sign-out then sign-in",
    async (load) => {
      await load();
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
      LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
      await load();
    },
  ],
  [
    "the settings query is invalidated and reread",
    async (load) => {
      await load();
      await locationQueryClient.invalidateQueries({
        queryKey:
          CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID).queryKey,
      });
      await load();
    },
  ],
  [
    "a settings reader is on screen while a load reads",
    async () => {
      // The second read starts before the screen's own read has settled.
      const observer = new QueryObserver(
        locationQueryClient,
        CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
      );
      const unsubscribe = observer.subscribe(() => {});
      await CatalogReads.readGeocodingBinding(_captureTicket());
      await vi.waitFor(() => {
        expect(locationQueryClient.isFetching()).toBe(0);
      });
      unsubscribe();
    },
  ],
];

beforeEach(() => {
  resetExecutedLocationRefreshState();
  locationSettingsGetByDatasetIdMock.mockResolvedValue(undefined);
  locationQueryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: 6 * 60 * 1000, retry: false } },
  });
  LocationReadScope.setDependenciesForTest({
    queryClient: locationQueryClient,
    duckDbClient: {
      dropTableViewAndFile: (options) => {
        return activeHarness.dropTableViewAndFile(options);
      },
    },
  });
  CatalogReads.setDependenciesForTest({
    queryClient: locationQueryClient,
    isOnline: () => {
      return true;
    },
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
});

afterEach(() => {
  vi.restoreAllMocks();
  resetTrackedLocationLookupsForTest();
  LocationReadScope.resetForTest();
  CatalogReads.resetForTest();
});

describe("reconnect after an earlier location change, executed", () => {
  it.each(
    HISTORIES.flatMap(([name, history]) => {
      return [1, 2].map((reconnects) => {
        return [name, reconnects, history] as const;
      });
    }),
  )(
    "runs a dataset without settings once after %s, with %i reconnects",
    async (_name, reconnects, history) => {
      await runWithExecutedNodeDuckDb(async (context) => {
        const { harness } = context;
        const load = await _createLoad(context);
        await history(load);
        const dropSpy = vi.spyOn(harness, "dropTableViewAndFile");
        const runRawQuery = harness.runRawQuery.bind(harness);
        const runSpy = vi
          .spyOn(harness, "runRawQuery")
          .mockImplementation(async (sql, options) => {
            Array.from({ length: reconnects }).forEach(() => {
              LocationReadScope.onReconnect();
            });
            return await runRawQuery(sql, options);
          });

        expect(await load()).toEqual([ORDINARY_ROW]);
        expect(runSpy).toHaveBeenCalledTimes(1);
        expect(dropSpy).not.toHaveBeenCalled();
      });
    },
  );

  it("retires a joined dataset whose settings are now null", async () => {
    const ticket = _captureTicket();
    const { proof } = await CatalogReads.readGeocodingBindingWithProof(ticket);
    LocationReadScope.trackJoinedDataset({
      datasetId: LOCATED_DATASET_ID,
      ticket,
    });

    LocationReadScope.onReconnect();

    expect(LocationSnapshots.isConsumptionProofCurrent(proof)).toBe(false);
  });
});
