/**
 * Reading settings and found locations again keeps an earlier reader's proof
 * current only while the server answers with exactly the same data and nothing
 * invalidated it in between.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FOUND_LOCATION_ID,
  LOCATED_CITY_COLUMN_ID,
  LOCATED_DATASET_ID,
  LOCATED_STREET_COLUMN_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  captureCatalogTestTicket,
  catchRejection,
  createCatalogReadsTestHarness,
  createDeferred,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type {
  LocationSnapshotConsumptionProof,
  LocationSnapshotProof,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";

const FIRST_READ_AT = Date.parse("2026-12-20T12:00:00.000Z");
/** How long the harness's query client answers from its cache. */
const FRESH_FOR_MS = 6 * 60 * 1000;
const SECOND_LOCATION_ID =
  "55555555-5555-4555-8555-555555555502" as GeocodedAddress.Id;

let harness: CatalogReadsTestHarness;
let now: number;

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
  now = FIRST_READ_AT;
  vi.spyOn(Date, "now").mockImplementation(() => {
    return now;
  });
});

afterEach(async () => {
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

type FoundRead = Readonly<{
  rows: GeocodedAddress.T[];
  proof: LocationSnapshotConsumptionProof;
}>;

/** Reads the settings, then the found locations, as a query does. */
async function _readFound(): Promise<FoundRead> {
  const ticket = captureCatalogTestTicket();
  const { binding } = await CatalogReads.readGeocodingBindingWithProof(ticket);
  const { rows, proof } = await CatalogReads.readFoundLocationsWithProof(
    ticket,
    binding,
  );
  expect(proof).toBeDefined();
  return { rows, proof: proof! };
}

/** The cached found-locations query, and the proof it holds now. */
function _getLiveFound() {
  const { queryKey } = CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID);
  const query = harness.queryClient.getQueryCache().find({ queryKey });
  expect(query).toBeDefined();
  const proof = LocationSnapshots.getProof(query!);
  expect(proof).toBeDefined();
  return { query: query!, proof: proof as LocationSnapshotProof };
}

/** Has the server answer with new copies of `rows`. */
function _serveFound(rows: readonly GeocodedAddress.T[]): void {
  harness.getFoundMock.mockImplementation(async () => {
    return rows.map((row) => {
      return { ...row };
    });
  });
}

/** The row without what the lookup service says about its own match. */
function _withoutScores(row: GeocodedAddress.T): GeocodedAddress.T {
  return {
    ...row,
    precision: undefined,
    matchedLevel: undefined,
    confidence: undefined,
  };
}

/** Mounts a reader of the found locations, as a page does. */
function _mountFoundObserver() {
  const observer = new QueryObserver(
    harness.queryClient,
    CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
  );
  const unsubscribe = observer.subscribe(() => {});
  const waitUntilSettled = async () => {
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
    });
  };
  return { observer, unsubscribe, waitUntilSettled };
}

describe("rereading location data the server has not changed", () => {
  it.each([
    { name: "found", rows: [makeFoundLocationForTest()] },
    { name: "empty found", rows: [] },
  ])(
    "keeps a verified $name proof current across expiry",
    async ({ rows }) => {
      _serveFound(rows);
      const first = await _readFound();
      const { query } = _getLiveFound();

      now = FIRST_READ_AT + FRESH_FOR_MS - 1;
      await _readFound();
      expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
      expect(harness.getFoundMock).toHaveBeenCalledTimes(1);

      now = FIRST_READ_AT + FRESH_FOR_MS;
      const second = await _readFound();

      expect(harness.getBindingMock).toHaveBeenCalledTimes(2);
      expect(harness.getFoundMock).toHaveBeenCalledTimes(2);
      expect(second.rows).toEqual(first.rows);
      expect(second.proof.requestId).toBeGreaterThan(first.proof.requestId);
      const live = _getLiveFound();
      expect(live.query).toBe(query);
      expect(live.proof.fetchedAt).toBe(FIRST_READ_AT + FRESH_FOR_MS);
      expect(live.proof.requestId).toBe(second.proof.requestId);
      expect(second.proof.foundEpoch).toBe(first.proof.foundEpoch);
      expect(LocationSnapshots.isConsumptionProofCurrent(first.proof)).toBe(
        true,
      );
    },
  );

  it("keeps an earlier proof current when a mounted reader refetches", async () => {
    const first = await _readFound();
    now = FIRST_READ_AT + 1_000;
    const { observer, unsubscribe, waitUntilSettled } = _mountFoundObserver();
    await waitUntilSettled();

    // Mounting checks access again, and answers from the cache.
    expect(harness.assertRelationsMock).toHaveBeenCalledTimes(1);
    expect(harness.getFoundMock).toHaveBeenCalledTimes(1);
    expect(_getLiveFound().proof.fetchedAt).toBe(FIRST_READ_AT);

    now = FIRST_READ_AT + 2_000;
    const refetched = await observer.refetch();
    unsubscribe();

    expect(harness.assertRelationsMock).toHaveBeenCalledTimes(2);
    expect(harness.getFoundMock).toHaveBeenCalledTimes(2);
    expect(refetched.data).toEqual(first.rows);
    expect(_getLiveFound().proof.fetchedAt).toBe(FIRST_READ_AT + 2_000);
    expect(LocationSnapshots.isConsumptionProofCurrent(first.proof)).toBe(true);
  });
});

describe("rereading location data the server has changed", () => {
  const row = makeFoundLocationForTest();
  const secondRow = makeFoundLocationForTest({
    id: SECOND_LOCATION_ID,
    addressKey: "10 downing st, london",
    addressText: "10 Downing St, London",
  });

  it.each<
    Readonly<{
      change: string;
      before?: GeocodedAddress.T[];
      after: GeocodedAddress.T[];
    }>
  >([
    { change: "latitude", after: [{ ...row, latitude: 51.6 }] },
    { change: "longitude", after: [{ ...row, longitude: -0.2 }] },
    { change: "ID", after: [{ ...row, id: SECOND_LOCATION_ID }] },
    { change: "address key", after: [{ ...row, addressKey: "another key" }] },
    { change: "address text", after: [{ ...row, addressText: "Another" }] },
    { change: "precision", after: [{ ...row, precision: "street" }] },
    { change: "matched label", after: [{ ...row, matchedLabel: "Another" }] },
    { change: "matched level", after: [{ ...row, matchedLevel: 1 }] },
    { change: "confidence", after: [{ ...row, confidence: 0.1 }] },
    {
      change: "creation time",
      after: [{ ...row, createdAt: "2026-12-20T11:00:00.000Z" }],
    },
    {
      change: "update time",
      after: [{ ...row, updatedAt: "2026-12-20T11:00:00.000Z" }],
    },
    {
      change: "source",
      before: [_withoutScores(row)],
      after: [{ ..._withoutScores(row), source: "manual" }],
    },
    {
      change: "status",
      after: [
        {
          ..._withoutScores(row),
          status: "not_found",
          latitude: undefined,
          longitude: undefined,
        },
      ],
    },
    { change: "added row", after: [row, secondRow] },
    { change: "removed row", before: [row, secondRow], after: [row] },
    {
      change: "order of rows",
      before: [row, secondRow],
      after: [secondRow, row],
    },
    { change: "last row removed", after: [] },
    { change: "first row", before: [], after: [row] },
  ])(
    "ends the earlier proof after one change: $change",
    async ({ before = [row], after }) => {
      _serveFound(before);
      const first = await _readFound();

      now = FIRST_READ_AT + FRESH_FOR_MS;
      _serveFound(after);
      const second = await _readFound();

      expect(second.rows).toEqual(after);
      expect(LocationSnapshots.isConsumptionProofCurrent(second.proof)).toBe(
        true,
      );
      expect(LocationSnapshots.isConsumptionProofCurrent(first.proof)).toBe(
        false,
      );
    },
  );

  it.each([
    {
      change: "order of address columns",
      settings: makeLocationSettingsForTest({
        addressColumnIds: [LOCATED_CITY_COLUMN_ID, LOCATED_STREET_COLUMN_ID],
      }),
    },
    {
      change: "update time",
      settings: makeLocationSettingsForTest({
        updatedAt: "2026-12-20T11:00:00.000Z",
      }),
    },
  ])(
    "ends the earlier proof when only the settings' $change changed",
    async ({ settings }) => {
      const first = await _readFound();

      now = FIRST_READ_AT + FRESH_FOR_MS;
      harness.getBindingMock.mockResolvedValue(settings);
      const second = await _readFound();

      expect(second.rows).toEqual(first.rows);
      expect(LocationSnapshots.isConsumptionProofCurrent(second.proof)).toBe(
        true,
      );
      expect(LocationSnapshots.isConsumptionProofCurrent(first.proof)).toBe(
        false,
      );
    },
  );
});

describe("rereading equal location data after it was invalidated", () => {
  it.each([
    {
      scope: "this dataset's found locations",
      getQueryKey: () => {
        return CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID).queryKey;
      },
    },
    {
      scope: "every dataset's found locations",
      getQueryKey: () => {
        return ["GeocodedAddressClient"];
      },
    },
  ])("ends the earlier proof for $scope", async ({ getQueryKey }) => {
    const first = await _readFound();

    await harness.queryClient.invalidateQueries({ queryKey: getQueryKey() });
    const second = await _readFound();

    expect(harness.getFoundMock).toHaveBeenCalledTimes(2);
    expect(second.rows).toEqual(first.rows);
    expect(LocationSnapshots.isConsumptionProofCurrent(second.proof)).toBe(
      true,
    );
    expect(LocationSnapshots.isConsumptionProofCurrent(first.proof)).toBe(
      false,
    );
  });
});

describe("rereading equal location data after the cached rows were overwritten", () => {
  it("ends the earlier proof", async () => {
    const answer = createDeferred<GeocodedAddress.T[]>();
    const first = await _readFound();

    now = FIRST_READ_AT + FRESH_FOR_MS;
    harness.getFoundMock.mockReturnValueOnce(answer.promise);
    const pending = _readFound();
    await vi.waitFor(() => {
      expect(harness.getFoundMock).toHaveBeenCalledTimes(2);
    });
    harness.queryClient.setQueryData(
      CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID).queryKey,
      [makeFoundLocationForTest({ latitude: 1 })],
    );
    answer.resolve([makeFoundLocationForTest()]);
    const second = await pending;

    expect(second.rows).toEqual(first.rows);
    expect(LocationSnapshots.isConsumptionProofCurrent(second.proof)).toBe(
      true,
    );
    expect(LocationSnapshots.isConsumptionProofCurrent(first.proof)).toBe(
      false,
    );
  });
});

describe("a found-locations request that answers after its replacement", () => {
  it.each<
    Readonly<{
      answer: string;
      settle: (
        late: ReturnType<typeof createDeferred<GeocodedAddress.T[]>>,
      ) => void;
    }>
  >([
    {
      answer: "other rows",
      settle: (late) => {
        late.resolve([makeFoundLocationForTest({ latitude: 1 })]);
      },
    },
    {
      answer: "an error",
      settle: (late) => {
        late.reject(new Error("The server is down"));
      },
    },
  ])("leaves the replacement in place after $answer", async ({ settle }) => {
    const late = createDeferred<GeocodedAddress.T[]>();
    await _readFound();
    const { observer, unsubscribe, waitUntilSettled } = _mountFoundObserver();
    await waitUntilSettled();

    harness.getFoundMock.mockReturnValueOnce(late.promise);
    const superseded = catchRejection(observer.refetch());
    await vi.waitFor(() => {
      expect(harness.getFoundMock).toHaveBeenCalledTimes(2);
    });
    await observer.refetch();
    const winner = _getLiveFound();
    expect(harness.getFoundMock).toHaveBeenCalledTimes(3);

    settle(late);
    await superseded;
    await waitUntilSettled();

    const live = _getLiveFound();
    expect(live.proof).toBe(winner.proof);
    expect(LocationSnapshots.isConsumptionProofCurrent(winner.proof)).toBe(
      true,
    );
    expect(live.query.state.data).toBe(winner.proof.snapshotValue);
    expect(live.query.state.status).toBe("success");
    expect(observer.getCurrentResult().data).toEqual([
      makeFoundLocationForTest({ id: FOUND_LOCATION_ID }),
    ]);
    unsubscribe();
  });
});
