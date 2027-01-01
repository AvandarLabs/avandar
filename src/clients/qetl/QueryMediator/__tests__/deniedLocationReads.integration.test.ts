/**
 * Integration tests for what every location reader does when the server
 * refuses a read: the query loader, the saved query source check, the mounted
 * settings and found location queries, address collection, and the column
 * catalog.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { LocationAuthDeniedError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import { DatasetDuckDbCoordinator } from "@/clients/DuckDbClient/DatasetDuckDbCoordinator/DatasetDuckDbCoordinator";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  captureCatalogTestTicket,
  createCatalogReadsTestHarness,
  createDeferred,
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
  OTHER_USER_ID,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { collectAddressChains } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/collectAddressChains";
import {
  loadDatasetLocations,
  NO_DATASET_LOCATIONS,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { createCurrentLocationSourceReader } from "@/clients/qetl/QueryMediator/relationLoading/createCurrentLocationSourceReader";
import { createScopeLinkedQuerySignal } from "@/clients/qetl/QueryMediator/scopeLinkedQuerySignal";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import type * as duckdb from "@duckdb/duckdb-wasm";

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
const PAST_FRESHNESS_MS = 7 * 60 * 1000;
const SESSION_ID = "session-1";

let harness: CatalogReadsTestHarness;
const getColumnsMock = vi.fn();

function _loadForQuery(): Promise<unknown> {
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

function _readSettingsQuery(): Promise<unknown> {
  return harness.queryClient.fetchQuery(
    CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
  );
}

function _readFoundLocationsQuery(): Promise<unknown> {
  return harness.queryClient.fetchQuery(
    CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
  );
}

function _collectAddresses(): Promise<unknown> {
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

function _readColumns(): Promise<unknown> {
  return CatalogReads.readDatasetColumns([LOCATED_DATASET_ID]);
}

/** A joint read is kept under its own key, so it always asks the server. */
function _readColumnsOfBothDatasets(): Promise<unknown> {
  return CatalogReads.readDatasetColumns([
    LOCATED_DATASET_ID,
    OTHER_DATASET_ID,
  ]);
}

const READERS: readonly ReaderCase[] = [
  { label: "a query load", refused: "settings", read: _loadForQuery },
  { label: "a query load", refused: "found", read: _loadForQuery },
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
    read: _readSettingsQuery,
  },
  { label: "the settings query", refused: "dataset", read: _readSettingsQuery },
  {
    label: "the settings query",
    refused: "workspace list",
    read: _readSettingsQuery,
  },
  {
    label: "the settings query",
    refused: "dataset list",
    read: _readSettingsQuery,
  },
  {
    label: "the found locations query",
    refused: "found",
    read: _readFoundLocationsQuery,
  },
  {
    label: "the found locations query",
    refused: "settings",
    read: _readFoundLocationsQuery,
  },
  { label: "address collection", refused: "dataset", read: _collectAddresses },
  { label: "address collection", refused: "columns", read: _collectAddresses },
  { label: "address collection", refused: "settings", read: _collectAddresses },
  { label: "address collection", refused: "found", read: _collectAddresses },
  { label: "the column catalog", refused: "columns", read: _readColumns },
];

const REFUSED_READS = READERS.flatMap((reader) => {
  return ([401, 403] as const).map((status) => {
    return { ...reader, status };
  });
});

function _makeHttpError(status: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

function _getRequestMock(request: RefusableRequest) {
  return {
    columns: getColumnsMock,
    dataset: datasetGetByIdMock,
    "dataset list": harness.assertRelationsMock,
    found: harness.getFoundMock,
    settings: harness.getBindingMock,
    "workspace list": harness.assertMembershipMock,
  }[request];
}

function _settle(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((error: unknown) => {
    return error;
  });
}

function _flushMacrotask(): Promise<void> {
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
function _countKeptLocations(datasetId: Dataset.Id): number {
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
async function _keepAgedLocations(): Promise<void> {
  await _keepLocations(LOCATED_DATASET_ID);
  await _keepLocations(OTHER_DATASET_ID);
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + PAST_FRESHNESS_MS);
}

/** Replaces the session's token while the same session stays signed in. */
function _refreshToken(): void {
  LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
    sessionId: SESSION_ID,
  });
}

function _mountSettingsQuery() {
  const observer = new QueryObserver(
    harness.queryClient,
    CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
  );
  return { observer, unmount: observer.subscribe(() => {}) };
}

function _mountFoundLocationsQuery() {
  const observer = new QueryObserver(
    harness.queryClient,
    CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
  );
  return { observer, unmount: observer.subscribe(() => {}) };
}

beforeEach(() => {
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
});

afterEach(async () => {
  await teardownCatalogReadsTestHarness(harness.queryClient);
  AvaQueryClient.clear();
});

describe("location readers refused by the server", () => {
  it.each(REFUSED_READS)(
    "ends access when the server answers $status to the $refused request of $label",
    async ({ read, refused, status }) => {
      const ticket = captureCatalogTestTicket();
      const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
      _getRequestMock(refused).mockRejectedValue(_makeHttpError(status));

      await _settle(read());

      expect({
        dataset: LocationReadScope.isCurrent(ticket),
        sibling: LocationReadScope.isCurrent(siblingTicket),
      }).toEqual({ dataset: false, sibling: status === 403 });
    },
  );

  it.each(REFUSED_READS)(
    "keeps no locations of the dataset after $status to the $refused request of $label",
    async ({ read, refused, status }) => {
      await _keepAgedLocations();
      _getRequestMock(refused).mockRejectedValue(_makeHttpError(status));

      await _settle(read());

      expect({
        dataset: _countKeptLocations(LOCATED_DATASET_ID),
        sibling: _countKeptLocations(OTHER_DATASET_ID),
      }).toEqual({ dataset: 0, sibling: status === 403 ? 2 : 0 });
    },
  );

  it.each(REFUSED_READS)(
    "leaves a newer session alone when $status to the $refused request of $label arrives late",
    async ({ read, refused, status }) => {
      const answer = createDeferred<never>();
      const requestMock = _getRequestMock(refused);
      requestMock.mockReturnValue(answer.promise);
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID, {
        sessionId: "session-2",
      });
      const newerTicket = LocationReadScope.capture({
        userId: OTHER_USER_ID,
        workspaceId: LOCATED_WORKSPACE_ID,
        datasetId: LOCATED_DATASET_ID,
      });
      answer.reject(_makeHttpError(status));
      await outcome;
      await _flushMacrotask();

      expect(LocationReadScope.isCurrent(newerTicket)).toBe(true);
    },
  );

  it.each(READERS)(
    "leaves access granted again alone when 403 to the $refused request of $label arrives late",
    async ({ read, refused }) => {
      const answer = createDeferred<never>();
      const requestMock = _getRequestMock(refused);
      requestMock.mockReturnValue(answer.promise);
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      LocationReadScope.revoke(LOCATED_DATASET_ID);
      const newerTicket = captureCatalogTestTicket();
      answer.reject(_makeHttpError(403));
      await outcome;
      await _flushMacrotask();

      expect(LocationReadScope.isCurrent(newerTicket)).toBe(true);
    },
  );

  it.each(READERS)(
    "ends the session once when 401 to the $refused request of $label arrives after only its dataset's access changed",
    async ({ read, refused }) => {
      const answer = createDeferred<never>();
      const requestMock = _getRequestMock(refused);
      requestMock.mockReturnValue(answer.promise);
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      LocationReadScope.revoke(LOCATED_DATASET_ID);
      answer.reject(_makeHttpError(401));
      await outcome;
      await _flushMacrotask();

      expect(LocationReadScope.getSessionGeneration() - generation).toBe(1);
    },
  );

  it.each(READERS)(
    "delivers nothing from the pending $refused request of $label once another read is refused",
    async ({ read, refused }) => {
      const answer = createDeferred<unknown>();
      const requestMock = _getRequestMock(refused);
      const value = await requestMock({
        datasetId: LOCATED_DATASET_ID,
        id: LOCATED_DATASET_ID,
        referencedDatasetIds: [LOCATED_DATASET_ID],
      });
      requestMock.mockClear();
      requestMock.mockReturnValueOnce(answer.promise);
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      const other =
        refused === "columns"
          ? { mock: harness.getBindingMock, read: _readSettingsQuery }
          : { mock: getColumnsMock, read: _readColumnsOfBothDatasets };
      const ticket = captureCatalogTestTicket();
      other.mock.mockRejectedValue(_makeHttpError(403));
      await _settle(other.read());
      expect(LocationReadScope.isCurrent(ticket)).toBe(false);
      answer.resolve(value);

      const delivered = await outcome;
      expect(delivered instanceof Error ? undefined : delivered).toBe(
        undefined,
      );
      expect(_countKeptLocations(LOCATED_DATASET_ID)).toBe(0);
    },
  );

  it.each(READERS)(
    "keeps access when the $refused request of $label fails without a refusal",
    async ({ read, refused }) => {
      const ticket = captureCatalogTestTicket();
      _getRequestMock(refused).mockRejectedValue(_makeHttpError(500));

      await _settle(read());

      expect(LocationReadScope.isCurrent(ticket)).toBe(true);
    },
  );

  it.each([
    ["PGRST301", false],
    ["42501", true],
  ] as const)(
    "ends access when the dataset request fails with only the code %s",
    async (code, isSiblingCurrent) => {
      const ticket = captureCatalogTestTicket();
      const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
      datasetGetByIdMock.mockRejectedValue(
        Object.assign(new Error("refused"), { code }),
      );

      await _settle(_collectAddresses());

      expect(LocationReadScope.isCurrent(ticket)).toBe(false);
      expect(LocationReadScope.isCurrent(siblingTicket)).toBe(isSiblingCurrent);
    },
  );
});

describe("location readers answered 401 after the session's token refreshed", () => {
  it.each(READERS)(
    "keeps access when the $refused request of $label succeeds with the new token",
    async ({ read, refused }) => {
      const requestMock = _getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValueOnce(answer.promise);
      const ticket = captureCatalogTestTicket();
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      _refreshToken();
      answer.reject(_makeHttpError(401));

      expect(await outcome).not.toBeInstanceOf(Error);
      expect(LocationReadScope.isCurrent(ticket)).toBe(true);
    },
  );

  it.each(READERS)(
    "ends the session once when the $refused request of $label is refused with the new token too",
    async ({ read, refused }) => {
      const requestMock = _getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockRejectedValue(_makeHttpError(401));
      requestMock.mockReturnValueOnce(answer.promise);
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      _refreshToken();
      answer.reject(_makeHttpError(401));
      await outcome;

      expect({
        requests: requestMock.mock.calls.length,
        sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
      }).toEqual({ requests: 2, sessionsEnded: 1 });
    },
  );

  it.each(READERS)(
    "ends the session once when the token refreshes again before the $refused request of $label is refused twice",
    async ({ read, refused }) => {
      const requestMock = _getRequestMock(refused);
      const answers = [createDeferred<never>(), createDeferred<never>()];
      requestMock.mockRejectedValue(_makeHttpError(401));
      answers.forEach(({ promise }) => {
        requestMock.mockReturnValueOnce(promise);
      });
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = _settle(read());

      for (const [index, answer] of answers.entries()) {
        await vi.waitFor(() => {
          expect(requestMock).toHaveBeenCalledTimes(index + 1);
        });
        _refreshToken();
        answer.reject(_makeHttpError(401));
      }
      await outcome;

      expect({
        requests: requestMock.mock.calls.length,
        sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
      }).toEqual({ requests: 2, sessionsEnded: 1 });
    },
  );

  it.each(READERS)(
    "keeps the session when only the dataset's access also changed before the $refused request of $label was refused",
    async ({ read, refused }) => {
      const requestMock = _getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValueOnce(answer.promise);
      const generation = LocationReadScope.getSessionGeneration();
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      _refreshToken();
      LocationReadScope.revoke(LOCATED_DATASET_ID);
      answer.reject(_makeHttpError(401));
      await outcome;
      await _flushMacrotask();

      expect(LocationReadScope.getSessionGeneration()).toBe(generation);
    },
  );

  it.each(READERS)(
    "ends access to the dataset when the $refused request of $label is answered 403 instead",
    async ({ read, refused }) => {
      const requestMock = _getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValueOnce(answer.promise);
      const ticket = captureCatalogTestTicket();
      const outcome = _settle(read());
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      _refreshToken();
      answer.reject(_makeHttpError(403));
      await outcome;

      expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    },
  );
});

describe("a query load that shares a mounted query's pending request", () => {
  it.each([
    { refused: "settings", status: 401, mount: _mountSettingsQuery },
    { refused: "settings", status: 403, mount: _mountSettingsQuery },
    { refused: "found", status: 401, mount: _mountFoundLocationsQuery },
    { refused: "found", status: 403, mount: _mountFoundLocationsQuery },
  ] as const)(
    "fails with the server's $status to the $refused request",
    async ({ refused, status, mount }) => {
      const requestMock = _getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValue(answer.promise);
      const { unmount } = mount();
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      const outcome = _settle(_loadForQuery());
      await _flushMacrotask();
      answer.reject(_makeHttpError(status));

      const error = await outcome;
      expect(error).toBeInstanceOf(LocationAuthDeniedError);
      expect(error).toMatchObject({ status });
      expect(requestMock).toHaveBeenCalledTimes(1);
      unmount();
    },
  );

  it.each([
    { refused: "settings", mount: _mountSettingsQuery },
    { refused: "found", mount: _mountFoundLocationsQuery },
  ] as const)(
    "leaves the mounted $refused query failed, not loading, when its own request is refused",
    async ({ refused, mount }) => {
      const { observer, unmount } = mount();
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toBeDefined();
      });
      vi.spyOn(Date, "now").mockReturnValue(Date.now() + PAST_FRESHNESS_MS);
      _getRequestMock(refused).mockRejectedValue(_makeHttpError(403));

      await _settle(_loadForQuery());

      expect(observer.getCurrentResult()).toMatchObject({
        isError: true,
        data: undefined,
        fetchStatus: "idle",
      });
      unmount();
    },
  );
});

describe("the column catalog refused by the server", () => {
  it.each([401, 403])(
    "answers nothing instead of kept columns on %s",
    async (status) => {
      await _readColumns();
      await harness.queryClient.invalidateQueries();
      getColumnsMock.mockRejectedValue(_makeHttpError(status));

      expect(await _readColumns()).toBeUndefined();
    },
  );
});

describe("mounted location queries refused by the server", () => {
  it.each([
    { refused: "settings", status: 401, mount: _mountSettingsQuery },
    { refused: "settings", status: 403, mount: _mountSettingsQuery },
    { refused: "dataset", status: 403, mount: _mountSettingsQuery },
    { refused: "found", status: 401, mount: _mountFoundLocationsQuery },
    { refused: "found", status: 403, mount: _mountFoundLocationsQuery },
    { refused: "settings", status: 403, mount: _mountFoundLocationsQuery },
  ] as const)(
    "shows a failure, not endless loading, on $status to the $refused request",
    async ({ refused, status, mount }) => {
      const ticket = captureCatalogTestTicket();
      _getRequestMock(refused).mockRejectedValue(_makeHttpError(status));
      const { observer, unmount } = mount();

      await vi.waitFor(() => {
        expect(LocationReadScope.isCurrent(ticket)).toBe(false);
        expect(observer.getCurrentResult()).toMatchObject({
          isError: true,
          data: undefined,
          fetchStatus: "idle",
        });
      });
      unmount();
    },
  );

  it("reloads refused settings once the same session refreshes", async () => {
    harness.getBindingMock.mockRejectedValueOnce(_makeHttpError(401));
    const { observer, unmount } = _mountSettingsQuery();
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().isError).toBe(true);
    });

    _refreshToken();

    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(
        makeLocationSettingsForTest({ datasetId: LOCATED_DATASET_ID }),
      );
    });
    unmount();
  });

  it("reloads refused found locations once the same session refreshes", async () => {
    harness.getFoundMock.mockRejectedValueOnce(_makeHttpError(401));
    const { observer, unmount } = _mountFoundLocationsQuery();
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().isError).toBe(true);
    });

    _refreshToken();

    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual([
        makeFoundLocationForTest({ datasetId: LOCATED_DATASET_ID }),
      ]);
    });
    unmount();
  });

  it("withholds mounted settings when the found locations are refused", async () => {
    const { observer, unmount } = _mountSettingsQuery();
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toBeDefined();
    });
    harness.getFoundMock.mockRejectedValue(_makeHttpError(403));

    await _settle(_readFoundLocationsQuery());

    expect(observer.getCurrentResult().data).toBeUndefined();
    unmount();
  });

  it("stops a running query of the dataset when mounted settings are refused", async () => {
    const { signal, cleanup } = createScopeLinkedQuerySignal({
      ticketsByDatasetId: { [LOCATED_DATASET_ID]: captureCatalogTestTicket() },
    });
    harness.getBindingMock.mockRejectedValue(_makeHttpError(403));

    await _settle(_readSettingsQuery());

    expect(signal?.aborted).toBe(true);
    cleanup();
  });
});
