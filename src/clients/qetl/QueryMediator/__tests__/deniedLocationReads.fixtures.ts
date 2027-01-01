/**
 * Mocks, readers and setup shared by the integration tests for location reads
 * the server refuses.
 */

import { QueryObserver } from "@tanstack/react-query";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  captureCatalogTestTicket,
  createCatalogReadsTestHarness,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  createStubDuckDbConnection,
  createStubRunQueryForTest,
  makeCollectorColumnsForTest,
  makeCollectorDatasetForTest,
  makeFiveKeyDistinctAddresses,
  makeWorkspaceRunnerOptionsForTest,
  OTHER_DATASET_ID,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import {
  loadDatasetLocations,
  NO_DATASET_LOCATIONS,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { createCurrentLocationSourceReader } from "@/clients/qetl/QueryMediator/relationLoading/createCurrentLocationSourceReader";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import type * as duckdb from "@duckdb/duckdb-wasm";
import type { Mock } from "vitest";

/** The client and DuckDB stubs the mocked modules answer with. */
const {
  datasetGetByIdMock,
  dropTableViewAndFileMock,
  readDistinctAddressesMock,
  runRawQueryMock,
  withConnectionMock,
} = vi.hoisted(() => {
  return {
    datasetGetByIdMock: vi.fn(),
    dropTableViewAndFileMock: vi.fn(),
    readDistinctAddressesMock: vi.fn(),
    runRawQueryMock: vi.fn(),
    withConnectionMock: vi.fn(),
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", async () => {
  const { buildCachedClientMock } =
    await import("@/clients/qetl/QueryMediator/__tests__/buildCachedClientMock");
  return {
    DatasetClient: buildCachedClientMock({
      clientName: "DatasetClient",
      methods: { getById: datasetGetByIdMock },
    }),
  };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return {
    DuckDbClient: {
      dropTableViewAndFile: dropTableViewAndFileMock,
      readDistinctAddresses: readDistinctAddressesMock,
      runRawQuery: runRawQueryMock,
      withConnection: withConnectionMock,
    },
  };
});

/** The server request a reader makes that the server can refuse. */
type RefusableRequest =
  | "columns"
  | "dataset"
  | "dataset list"
  | "found"
  | "settings"
  | "workspace list";

type ReaderCase = Readonly<{
  label: string;
  refused: RefusableRequest;
  read: () => Promise<unknown>;
}>;

const LOCATION_QUERY_PREFIXES = [
  "DatasetGeocodingBindingClient",
  "GeocodedAddressClient",
] as const;
/** Longer than kept locations stay fresh. */
export const PAST_FRESHNESS_MS = 7 * 60 * 1000;
const SESSION_ID = "session-1";

/** The catalog harness of the running test. */
export let harness: CatalogReadsTestHarness;
/** Answers the column requests. */
export const getColumnsMock = vi.fn();

/** Loads the dataset locations a query would. */
export function loadForQuery(): Promise<unknown> {
  return loadDatasetLocations({
    tickets: { [LOCATED_DATASET_ID]: captureCatalogTestTicket() },
    columns: makeLocatedColumnsForTest(),
  });
}

function _checkSavedQuerySource(): Promise<unknown> {
  const readCurrentSources = createCurrentLocationSourceReader({
    attempt: createPartialDoubleForTest<QueryAttempt>({ nestedReads: [] }),
    locations: NO_DATASET_LOCATIONS,
    runnerOptions: makeWorkspaceRunnerOptionsForTest(),
  });
  return readCurrentSources([
    createPartialDoubleForTest<VirtualLocationSource>({
      datasetId: LOCATED_DATASET_ID,
      state: "ready",
    }),
  ]);
}

/** Fetches the settings query. */
export function readSettingsQuery(): Promise<unknown> {
  return harness.queryClient.fetchQuery(
    CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
  );
}

/** Fetches the found locations query. */
export function readFoundLocationsQuery(): Promise<unknown> {
  return harness.queryClient.fetchQuery(
    CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
  );
}

/** Collects the addresses of the dataset. */
export function collectAddresses(): Promise<unknown> {
  return collectAddressChains({
    runnerOptions: makeWorkspaceRunnerOptionsForTest(),
    runQuery: createStubRunQueryForTest().runQuery,
    collectOptions: {
      datasetId: LOCATED_DATASET_ID,
      addressColumnOriginalNames: ["street", "city"],
      countryName: "United Kingdom",
      onlyMissing: true,
    },
  });
}

/** Reads the dataset columns. */
export function readColumns(): Promise<unknown> {
  return CatalogReads.readDatasetColumns([LOCATED_DATASET_ID]);
}

/** A joint read is kept under its own key, so it always asks the server. */
export function readColumnsOfBothDatasets(): Promise<unknown> {
  return CatalogReads.readDatasetColumns([
    LOCATED_DATASET_ID,
    OTHER_DATASET_ID,
  ]);
}

/** Every reader paired with each request it can have refused. */
export const READERS: readonly ReaderCase[] = [
  { label: "a query load", refused: "settings", read: loadForQuery },
  { label: "a query load", refused: "found", read: loadForQuery },
  {
    label: "a saved query source check",
    refused: "settings",
    read: _checkSavedQuerySource,
  },
  {
    label: "a saved query source check",
    refused: "columns",
    read: _checkSavedQuerySource,
  },
  {
    label: "the settings query",
    refused: "settings",
    read: readSettingsQuery,
  },
  { label: "the settings query", refused: "dataset", read: readSettingsQuery },
  {
    label: "the settings query",
    refused: "workspace list",
    read: readSettingsQuery,
  },
  {
    label: "the settings query",
    refused: "dataset list",
    read: readSettingsQuery,
  },
  {
    label: "the found locations query",
    refused: "found",
    read: readFoundLocationsQuery,
  },
  {
    label: "the found locations query",
    refused: "settings",
    read: readFoundLocationsQuery,
  },
  { label: "address collection", refused: "dataset", read: collectAddresses },
  { label: "address collection", refused: "columns", read: collectAddresses },
  { label: "address collection", refused: "settings", read: collectAddresses },
  { label: "address collection", refused: "found", read: collectAddresses },
  { label: "the column catalog", refused: "columns", read: readColumns },
];

/** Every reader case under both refusal statuses. */
export const REFUSED_READS = READERS.flatMap((reader) => {
  return ([401, 403] as const).map((status) => {
    return { ...reader, status };
  });
});

/** An error carrying an HTTP status. */
export function makeHttpError(status: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

/** The mock answering one kind of request. */
export function getRequestMock(request: RefusableRequest): Mock {
  return {
    columns: getColumnsMock,
    dataset: datasetGetByIdMock,
    "dataset list": harness.assertRelationsMock,
    found: harness.getFoundMock,
    settings: harness.getBindingMock,
    "workspace list": harness.assertMembershipMock,
  }[request];
}

/** Resolves with the value or the error. */
export function settle(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

/** Waits one macrotask. */
export function flushMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Reads and keeps one dataset's settings and found locations. */
async function _keepLocations(datasetId: Dataset.Id): Promise<void> {
  const ticket = captureCatalogTestTicket(datasetId);
  const binding = await CatalogReads.readGeocodingBinding(ticket);
  await CatalogReads.readFoundLocations(ticket, binding);
}

/** How many location answers about this dataset are still kept. */
export function countKeptLocations(datasetId: Dataset.Id): number {
  return LOCATION_QUERY_PREFIXES.flatMap((prefix) => {
    return harness.queryClient.getQueryCache().findAll({ queryKey: [prefix] });
  }).filter((query) => {
    return (
      query.state.data !== undefined &&
      JSON.stringify(query.queryKey).includes(datasetId)
    );
  }).length;
}

/** Keeps both datasets' locations, then ages them so each read asks again. */
export async function keepAgedLocations(): Promise<void> {
  await _keepLocations(LOCATED_DATASET_ID);
  await _keepLocations(OTHER_DATASET_ID);
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + PAST_FRESHNESS_MS);
}

/** Replaces the session's token while the same session stays signed in. */
export function refreshToken(): void {
  LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
    sessionId: SESSION_ID,
  });
}

/** A subscribed observer and how to unsubscribe it. */
type MountedQuery = Readonly<{
  observer: Readonly<{
    getCurrentResult: () => Readonly<{ data: unknown; isError: boolean }>;
  }>;
  unmount: () => void;
}>;

/** Subscribes an observer to the settings query. */
export function mountSettingsQuery(): MountedQuery {
  const observer = new QueryObserver(
    harness.queryClient,
    CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
  );
  return { observer, unmount: observer.subscribe(() => {}) };
}

/** Subscribes an observer to found locations. */
export function mountFoundLocationsQuery(): MountedQuery {
  const observer = new QueryObserver(
    harness.queryClient,
    CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
  );
  return { observer, unmount: observer.subscribe(() => {}) };
}

/** Resets the harness, mocks and access for one test. */
export function setUpDeniedReads(): void {
  harness = createCatalogReadsTestHarness();
  AvaQueryClient.clear();
  AvaQueryClient.setDefaultOptions({ queries: { retry: false } });
  // Ending access marks a loaded table invalid, and the stubbed load below
  // never clears that mark for the next test.
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(LOCATED_DATASET_ID);
  DatasetDuckDbCoordinator.clearPublicSnapshotDatasetOwner(OTHER_DATASET_ID);
  CatalogReads.setDependenciesForTest({
    getDatasetById: undefined,
    getDatasetColumns: getColumnsMock,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID, {
    sessionId: SESSION_ID,
  });
  harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
    return makeLocationSettingsForTest({ datasetId });
  });
  harness.getFoundMock.mockImplementation(async ({ datasetId }) => {
    return [makeFoundLocationForTest({ datasetId })];
  });
  getColumnsMock.mockReset();
  getColumnsMock.mockResolvedValue(makeCollectorColumnsForTest());
  datasetGetByIdMock.mockReset();
  datasetGetByIdMock.mockResolvedValue(makeCollectorDatasetForTest());
  dropTableViewAndFileMock.mockResolvedValue(undefined);
  withConnectionMock.mockImplementation(
    async (run: (conn: duckdb.AsyncDuckDBConnection) => Promise<unknown>) => {
      return await run(createStubDuckDbConnection());
    },
  );
  runRawQueryMock.mockResolvedValue({
    data: ["street", "city", "notes"].map((name) => {
      return { column_name: name };
    }),
  });
  readDistinctAddressesMock.mockResolvedValue(makeFiveKeyDistinctAddresses());
}

/** Releases what one test left behind. */
export async function tearDownDeniedReads(): Promise<void> {
  await teardownCatalogReadsTestHarness(harness.queryClient);
  AvaQueryClient.clear();
}

export {
  /** Answers the dataset row requests. */
  datasetGetByIdMock,
};
