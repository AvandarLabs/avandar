/**
 * Integration tests for which access ends when the server refuses pending
 * reads that each name several datasets and share one of them.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  LOCATED_WORKSPACE_ID,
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
  OTHER_DATASET_ID,
  OTHER_USER_ID,
} from "@/clients/qetl/QueryMediator/datasetLocations/collectAddressChains/__tests__/collectAddressChains.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

type RefusedStatus = 401 | 403;

type PendingRead = Readonly<{
  refuse: (status: RefusedStatus) => Promise<void>;
}>;

const SHARED_DATASET_ID = "88888888-8888-4888-8888-888888888881" as Dataset.Id;
const ALL_DATASET_IDS = [
  OTHER_DATASET_ID,
  LOCATED_DATASET_ID,
  SHARED_DATASET_ID,
] as const;
const SESSION_ID = "session-1";

/** The two reads, by position, in the order their refusals arrive. */
const ANSWER_ORDERS = [
  { order: "in the order they were sent", positions: [0, 1] },
  { order: "in reverse", positions: [1, 0] },
] as const;

let harness: CatalogReadsTestHarness;
const getColumnsMock = vi.fn();

function _makeHttpError(status: RefusedStatus): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

/** Sends a column read of these datasets and leaves it unanswered. */
function _sendColumnRead(datasetIds: readonly Dataset.Id[]): PendingRead {
  const answer = createDeferred<never>();
  getColumnsMock.mockReturnValueOnce(answer.promise);
  const outcome = CatalogReads.readDatasetColumns(datasetIds);
  return {
    refuse: async (status) => {
      answer.reject(_makeHttpError(status));
      expect(await outcome).toBeUndefined();
    },
  };
}

/** Sends two reads that share a dataset, before either is answered. */
function _sendOverlappingReads(): readonly [PendingRead, PendingRead] {
  return [
    _sendColumnRead([OTHER_DATASET_ID, SHARED_DATASET_ID]),
    _sendColumnRead([LOCATED_DATASET_ID, SHARED_DATASET_ID]),
  ];
}

/** How many times each dataset's own access has ended. */
function _countDatasetRevocations(): readonly number[] {
  return ALL_DATASET_IDS.map(LocationReadScope.getDatasetEpoch);
}

/** Replaces the session's token while the same session stays signed in. */
function _refreshToken(): void {
  LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
    sessionId: SESSION_ID,
  });
}

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
  getColumnsMock.mockReset();
  getColumnsMock.mockResolvedValue([]);
  CatalogReads.setDependenciesForTest({ getDatasetColumns: getColumnsMock });
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID, {
    sessionId: SESSION_ID,
  });
});

afterEach(async () => {
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

describe("pending reads that share a dataset", () => {
  it.each(ANSWER_ORDERS)(
    "end access to every dataset once when both are refused with 403 $order",
    async ({ positions }) => {
      const reads = _sendOverlappingReads();

      for (const position of positions) {
        await reads[position].refuse(403);
      }

      expect(_countDatasetRevocations()).toEqual([1, 1, 1]);
      expect(getColumnsMock).toHaveBeenCalledTimes(2);
    },
  );

  it.each(ANSWER_ORDERS)(
    "end the session once when the later read is refused with 401 and they are answered $order",
    async ({ positions }) => {
      const tickets = ALL_DATASET_IDS.map(captureCatalogTestTicket);
      const generation = LocationReadScope.getSessionGeneration();
      const reads = _sendOverlappingReads();

      for (const position of positions) {
        await reads[position].refuse(position === 0 ? 403 : 401);
      }

      expect({
        current: tickets.filter(LocationReadScope.isCurrent),
        sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
      }).toEqual({ current: [], sessionsEnded: 1 });
    },
  );

  it("end the session once when both are refused with 401", async () => {
    const generation = LocationReadScope.getSessionGeneration();
    const [earlier, later] = _sendOverlappingReads();

    await earlier.refuse(401);
    await later.refuse(401);

    expect(LocationReadScope.getSessionGeneration() - generation).toBe(1);
  });

  it("leave access to the shared dataset granted between their refusals alone", async () => {
    const [earlier, later] = _sendOverlappingReads();
    await earlier.refuse(403);
    const newerSharedTicket = captureCatalogTestTicket(SHARED_DATASET_ID);

    await later.refuse(403);

    expect(LocationReadScope.isCurrent(newerSharedTicket)).toBe(true);
    expect(_countDatasetRevocations()).toEqual([1, 1, 1]);
  });

  it.each([401, 403] as const)(
    "leave a newer account alone when the second %s arrives after the account changed",
    async (status) => {
      const [earlier, later] = _sendOverlappingReads();
      await earlier.refuse(403);
      LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID, {
        sessionId: "session-2",
      });
      const newerTickets = ALL_DATASET_IDS.map((datasetId) => {
        return LocationReadScope.capture({
          userId: OTHER_USER_ID,
          workspaceId: LOCATED_WORKSPACE_ID,
          datasetId,
        });
      });

      await later.refuse(status);

      expect(newerTickets.every(LocationReadScope.isCurrent)).toBe(true);
    },
  );

  it("end the session once when the later read is refused with the replaced token and the new one", async () => {
    const generation = LocationReadScope.getSessionGeneration();
    const [earlier, later] = _sendOverlappingReads();
    await earlier.refuse(403);
    _refreshToken();
    getColumnsMock.mockRejectedValue(_makeHttpError(401));

    await later.refuse(401);

    expect({
      requests: getColumnsMock.mock.calls.length,
      sessionsEnded: LocationReadScope.getSessionGeneration() - generation,
    }).toEqual({ requests: 3, sessionsEnded: 1 });
  });
});

describe("a read that joins a request sent before access was granted again", () => {
  it("ends access to the other dataset at once and asks again about the newer access", async () => {
    const datasetIds = [LOCATED_DATASET_ID, SHARED_DATASET_ID];
    const earlier = _sendColumnRead(datasetIds);
    LocationReadScope.revoke(SHARED_DATASET_ID);
    const newerSharedTicket = captureCatalogTestTicket(SHARED_DATASET_ID);
    const joined = CatalogReads.readDatasetColumns(datasetIds);

    await earlier.refuse(403);

    expect(await joined).toBeUndefined();
    expect({
      located: LocationReadScope.getDatasetEpoch(LOCATED_DATASET_ID),
      isNewerSharedCurrent: LocationReadScope.isCurrent(newerSharedTicket),
      requests: getColumnsMock.mock.calls.length,
    }).toEqual({ located: 1, isNewerSharedCurrent: true, requests: 2 });
  });
});
