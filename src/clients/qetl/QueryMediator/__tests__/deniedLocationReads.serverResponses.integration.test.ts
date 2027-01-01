/**
 * Integration tests for dataset and column requests the server refuses, sent
 * by a real Supabase client through the app's own query client and its retry
 * rule. Only the network is stubbed.
 */

import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { LocationAuthDeniedError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  captureCatalogTestTicket,
  catchRejection,
  createCatalogReadsTestHarness,
  createDeferred,
  makeCatalogTestDataset,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { readNullableDatasetById } from "@/clients/qetl/QueryMediator/CatalogReads/readNullableDatasetById";
import { OTHER_DATASET_ID } from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Session, User } from "@supabase/supabase-js";

const { fetchMock } = vi.hoisted(() => {
  return { fetchMock: vi.fn<typeof fetch>() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const dbClient = createClient("http://localhost:54321", "test-anon-key", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (...args: Parameters<typeof fetch>) => {
        return fetchMock(...args);
      },
    },
  });
  return {
    AvaSupabase: {
      db: () => {
        return dbClient;
      },
    },
  };
});

const PAST_FRESHNESS_MS = 7 * 60 * 1000;
const LONGER_THAN_ALL_RETRIES_MS = 60 * 1000;
const ANSWER_STEP_MS = 10;
const FORBIDDEN = { status: 403, body: { message: "Forbidden" } };
const EXPIRED_TOKEN = {
  status: 401,
  body: { code: "PGRST301", message: "JWT expired" },
};
const PERMISSION_DENIED = {
  status: 403,
  body: { code: "42501", message: "permission denied" },
};
const UNAVAILABLE = { status: 503, body: { message: "Unavailable" } };
const OVERLAPPING_DATASET_IDS = [
  LOCATED_DATASET_ID,
  OTHER_DATASET_ID,
  "88888888-8888-4888-8888-888888888881",
  "88888888-8888-4888-8888-888888888882",
] as Dataset.Id[];

function _makeResponse(
  options: Readonly<{ status: number; body: unknown }>,
): Response {
  return new Response(JSON.stringify(options.body), {
    status: options.status,
    headers: { "content-type": "application/json" },
  });
}

/** Lets every retry and back-off delay of `read` pass, then settles it. */
async function _settleWithRetries(read: Promise<unknown>): Promise<unknown> {
  const outcome = catchRejection(read);
  await vi.advanceTimersByTimeAsync(LONGER_THAN_ALL_RETRIES_MS);
  return await outcome;
}

function _readColumns(
  datasetId: Dataset.Id = LOCATED_DATASET_ID,
): Promise<unknown> {
  return CatalogReads.readDatasetColumns([datasetId]);
}

/** Opens the settings of a dataset whose own row must be read first. */
function _readSettings(
  datasetId: Dataset.Id = LOCATED_DATASET_ID,
): Promise<unknown> {
  return AvaQueryClient.fetchQuery(
    CatalogReads.getGeocodingBindingQuery(datasetId),
  );
}

/** Lets the dataset's own row be found without asking the server. */
function _stubDatasetRow(): void {
  CatalogReads.setDependenciesForTest({
    getDatasetById: async ({ id }) => {
      return makeCatalogTestDataset({ id });
    },
  });
}

/**
 * The lists that authorize a dataset's settings. Neither request names the
 * dataset it is sent for.
 */
const AUTHORIZING_LISTS = [
  {
    label: "dataset list",
    table: "datasets",
    useRealRead: () => {
      _stubDatasetRow();
      CatalogReads.setDependenciesForTest({ assertRelationsFn: undefined });
    },
  },
  {
    label: "workspace list",
    table: "workspace_memberships",
    useRealRead: () => {
      _stubDatasetRow();
      CatalogReads.setDependenciesForTest({ assertMembershipFn: undefined });
      vi.spyOn(AuthClient, "getCurrentSession").mockResolvedValue(
        createPartialDoubleForTest<Session>({
          user: createPartialDoubleForTest<User>({ id: LOCATED_USER_ID }),
        }),
      );
    },
  },
] as const;

function _countRequests(table: string): number {
  return fetchMock.mock.calls.filter(([request]) => {
    return String(request).includes(`/rest/v1/${table}?`);
  }).length;
}

/**
 * Opens a dataset's settings, ends its access while the list that authorizes
 * them is pending, and opens them again, so the newer read waits on the list
 * request sent before its access was granted.
 */
async function _joinListSentBeforeNewerAccess(table: string): Promise<
  Readonly<{
    refuse: () => void;
    settled: () => Promise<void>;
  }>
> {
  const answer = createDeferred<Response>();
  fetchMock.mockReturnValueOnce(answer.promise);
  const earlierRead = catchRejection(_readSettings());
  await vi.waitFor(() => {
    expect(_countRequests(table)).toBe(1);
  });
  LocationReadScope.revoke(LOCATED_DATASET_ID);
  const newerRead = catchRejection(_readSettings());
  await vi.dynamicImportSettled();
  await vi.advanceTimersByTimeAsync(ANSWER_STEP_MS);
  return {
    refuse: () => {
      answer.resolve(_makeResponse(PERMISSION_DENIED));
    },
    settled: async () => {
      await vi.advanceTimersByTimeAsync(LONGER_THAN_ALL_RETRIES_MS);
      await Promise.all([earlierRead, newerRead]);
    },
  };
}

function _readNewerDatasetRow(): Promise<unknown> {
  return readNullableDatasetById({
    datasetId: LOCATED_DATASET_ID,
    queryClient: AvaQueryClient,
  });
}

beforeEach(() => {
  vi.stubGlobal("navigator", { onLine: true });
  createCatalogReadsTestHarness();
  AvaQueryClient.clear();
  LocationReadScope.setDependenciesForTest({ queryClient: AvaQueryClient });
  CatalogReads.setDependenciesForTest({
    queryClient: AvaQueryClient,
    getDatasetById: undefined,
  });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID);
  fetchMock.mockReset();
  vi.useFakeTimers();
});

afterEach(async () => {
  vi.useRealTimers();
  await teardownCatalogReadsTestHarness(AvaQueryClient);
  vi.unstubAllGlobals();
});

describe("catalog requests refused by the server", () => {
  it.each([
    ["a 403 with no code", FORBIDDEN, true],
    [
      "a 401 with no code",
      { status: 401, body: { message: "Invalid API key" } },
      false,
    ],
    [
      "a 401 whose code alone would read as a 403",
      { status: 401, body: { code: "42501", message: "permission denied" } },
      false,
    ],
  ] as const)(
    "ends access when the dataset request is answered with %s",
    async (_label, answer, isSiblingCurrent) => {
      const ticket = captureCatalogTestTicket();
      const siblingTicket = captureCatalogTestTicket(OTHER_DATASET_ID);
      fetchMock.mockImplementation(async () => {
        return _makeResponse(answer);
      });

      await _settleWithRetries(_readSettings());

      expect({
        dataset: LocationReadScope.isCurrent(ticket),
        sibling: LocationReadScope.isCurrent(siblingTicket),
      }).toEqual({ dataset: false, sibling: isSiblingCurrent });
    },
  );

  it("ends the session once with a clean error when found locations are refused for an expired token", async () => {
    const generation = LocationReadScope.getSessionGeneration();
    CatalogReads.setDependenciesForTest({
      getDatasetById: async ({ id }) => {
        return makeCatalogTestDataset({ id });
      },
      getFoundLocationsByDatasetId: undefined,
    });
    fetchMock.mockImplementation(async () => {
      return _makeResponse(EXPIRED_TOKEN);
    });

    const error = await _settleWithRetries(
      AvaQueryClient.fetchQuery(
        CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
      ),
    );

    expect(error).toBeInstanceOf(LocationAuthDeniedError);
    expect(error).toMatchObject({
      message: "Failed to read found locations",
      status: 401,
    });
    expect({
      requests: fetchMock.mock.calls.length,
      sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
    }).toEqual({ requests: 1, sessionsEnded: 1 });
  });

  it.each([
    ["the column request", _readColumns],
    ["the dataset request", _readSettings],
  ] as const)(
    "sends %s once and ends the session once when its token is refused",
    async (_label, read) => {
      const generation = LocationReadScope.getSessionGeneration();
      fetchMock.mockImplementation(async () => {
        return _makeResponse(EXPIRED_TOKEN);
      });

      await _settleWithRetries(read());

      expect({
        requests: fetchMock.mock.calls.length,
        sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
      }).toEqual({ requests: 1, sessionsEnded: 1 });
    },
  );

  it.each([
    ["the column request", _readColumns],
    ["the dataset request", _readSettings],
  ] as const)(
    "keeps access granted again when %s sent before that is refused",
    async (_label, read) => {
      const answer = createDeferred<Response>();
      fetchMock.mockImplementation(async () => {
        return _makeResponse({ status: 200, body: [] });
      });
      fetchMock.mockReturnValueOnce(answer.promise);
      const earlierRead = catchRejection(read());
      await vi.advanceTimersByTimeAsync(0);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      LocationReadScope.revoke(LOCATED_DATASET_ID);
      const newerTicket = captureCatalogTestTicket();

      const columns = catchRejection(_readColumns());
      const settings = catchRejection(_readNewerDatasetRow());
      answer.resolve(_makeResponse(FORBIDDEN));
      await vi.advanceTimersByTimeAsync(LONGER_THAN_ALL_RETRIES_MS);
      await earlierRead;

      expect(await columns).toEqual([]);
      expect(await settings).toBeUndefined();
      expect(LocationReadScope.isCurrent(newerTicket)).toBe(true);
    },
  );

  it.each(AUTHORIZING_LISTS)(
    "keeps access granted again when the $label sent before that is refused",
    async ({ table, useRealRead }) => {
      useRealRead();
      const { refuse, settled } = await _joinListSentBeforeNewerAccess(table);
      const newerTicket = captureCatalogTestTicket();
      fetchMock.mockImplementation(async () => {
        return _makeResponse(UNAVAILABLE);
      });

      refuse();
      await settled();

      expect(_countRequests(table)).toBeGreaterThan(1);
      expect(LocationReadScope.isCurrent(newerTicket)).toBe(true);
    },
  );

  it.each(AUTHORIZING_LISTS)(
    "ends access granted again when the $label is refused again after that",
    async ({ table, useRealRead }) => {
      useRealRead();
      const { refuse, settled } = await _joinListSentBeforeNewerAccess(table);
      const newerTicket = captureCatalogTestTicket();
      fetchMock.mockImplementation(async () => {
        return _makeResponse(PERMISSION_DENIED);
      });

      refuse();
      await settled();

      expect(_countRequests(table)).toBe(2);
      expect(LocationReadScope.isCurrent(newerTicket)).toBe(false);
    },
  );

  it.each([
    ["column", _readColumns],
    ["dataset", _readSettings],
  ] as const)(
    "ends access to every dataset when their overlapping %s requests are each refused once",
    async (_label, read) => {
      const tickets = OVERLAPPING_DATASET_IDS.map((datasetId) => {
        return captureCatalogTestTicket(datasetId);
      });
      // Each request waits longer than the one before it, so every refusal
      // arrives on its own while the later requests are still pending.
      fetchMock.mockImplementation(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, ANSWER_STEP_MS * fetchMock.mock.calls.length);
        });
        return _makeResponse(FORBIDDEN);
      });

      await _settleWithRetries(
        Promise.allSettled(
          OVERLAPPING_DATASET_IDS.map((datasetId) => {
            return read(datasetId);
          }),
        ),
      );

      expect({
        requests: fetchMock.mock.calls.length,
        current: tickets.filter(LocationReadScope.isCurrent),
      }).toEqual({ requests: OVERLAPPING_DATASET_IDS.length, current: [] });
    },
  );

  it("ends access on a refused column request without a second try that could drop", async () => {
    fetchMock.mockImplementation(async () => {
      return _makeResponse({ status: 200, body: [] });
    });
    expect(await _settleWithRetries(_readColumns())).toEqual([]);
    vi.setSystemTime(Date.now() + PAST_FRESHNESS_MS);
    const ticket = captureCatalogTestTicket();
    fetchMock.mockReset();
    fetchMock.mockImplementationOnce(async () => {
      return _makeResponse(FORBIDDEN);
    });
    fetchMock.mockImplementation(async () => {
      throw new TypeError("Failed to fetch");
    });

    const columns = await _settleWithRetries(_readColumns());

    expect({
      columns,
      isCurrent: LocationReadScope.isCurrent(ticket),
      requests: fetchMock.mock.calls.length,
    }).toEqual({ columns: undefined, isCurrent: false, requests: 1 });
  });
});
