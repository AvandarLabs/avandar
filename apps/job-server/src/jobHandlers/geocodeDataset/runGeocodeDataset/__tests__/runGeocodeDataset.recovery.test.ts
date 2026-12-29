/**
 * Unit tests for `runGeocodeDataset` crash recovery, lost-checkpoint polling,
 * ambiguous POST fail-closed handling, authorize transport loss, and
 * idempotent settlement retries.
 */
import {
  BASE_URL,
  makeJsonResponse,
  SECRET_API_KEY,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  BASE_TIME_MS,
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { describe, expect, it } from "vitest";
import type { GeocodeSubmissionRecord } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const SUBMISSION_ID_1 = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const DEADLINE_AT = new Date(BASE_TIME_MS + 30 * 60_000).toISOString();

function _makeAcceptedRecord(
  overrides: Readonly<Partial<GeocodeSubmissionRecord>> = {},
): GeocodeSubmissionRecord {
  return {
    submissionId: SUBMISSION_ID_1,
    sequenceNo: 0,
    level: 0,
    textRefs: [0],
    lookupCount: 1,
    firstCount: 1,
    status: "accepted",
    providerBatchId: "batch_persisted_001",
    deadlineAt: DEADLINE_AT,
    retryUsed: false,
    ...overrides,
  };
}

describe("runGeocodeDataset crash recovery and transport-loss handling", () => {
  it("polls the ledger accepted batch ID when checkpoint state was lost", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialState: { level: 0, batches: [], resultsByText: {} },
      initialSubmissions: [_makeAcceptedRecord()],
      resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
    });
    harness.fakeProvider.batchTextsById.set("batch_persisted_001", ["Addr 1"]);

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual(["batch_persisted_001"]);
  });

  it("fails closed with geocoding_reconciliation_required on lost POST response with at most one POST", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      providerOverrides: {
        submitBatch: async () => {
          throw createGeocodeBatchProviderError({
            code: "geoapify_ambiguous",
            classification: "ambiguous",
          });
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.ledger.submissions[0]?.status).toBe("ambiguous");
    expect(harness.ledger.usageCharges).toBe(0);
  });

  it("inspects ledger and fails closed with zero POSTs when authorize commits dispatching then loses transport", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    let didDropAuthReply = false;
    const harness = createRunGeocodeDatasetHarness({
      chains,
      storeHooks: {
        onAuthorize: () => {
          if (!didDropAuthReply) {
            didDropAuthReply = true;
            const sub = harness.ledger.submissions[0]!;
            sub.status = "dispatching";
            sub.deadlineAt = DEADLINE_AT;
            throw createGeocodeStoreError("timeout");
          }
          return undefined;
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.ledger.submissions[0]?.status).toBe("dispatching");
  });

  it("resettles idempotently and charges usage once when settle commits acceptance then drops transport", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    let settleAttempts = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains,
      resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
      storeHooks: {
        onSettle: (params) => {
          settleAttempts += 1;
          if (settleAttempts === 1 && params.verdict === "accepted") {
            const sub = harness.ledger.submissions[0]!;
            if (sub.status !== "accepted") {
              sub.status = "accepted";
              sub.providerBatchId = params.batchId;
              harness.ledger.dailyUsed += sub.lookupCount;
              harness.ledger.monthlyUsed += sub.lookupCount;
              harness.ledger.usageCharges += sub.lookupCount;
            }
            throw createGeocodeStoreError("timeout");
          }
          return undefined;
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 0,
      },
    });
    expect(settleAttempts).toBe(2);
    expect(harness.ledger.usageCharges).toBe(1);
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
  });

  it("revalidates an existing reserved hold on resume and releases stale holds before replanning", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialAddresses: [
        {
          addressKey: "k1",
          status: "found",
          source: "manual",
          latitude: -12.0,
          longitude: -77.0,
          label: "Manual Row",
        },
      ],
      initialSubmissions: [
        _makeAcceptedRecord({
          textRefs: [0, 1],
          lookupCount: 2,
          firstCount: 2,
          status: "reserved",
          providerBatchId: undefined,
          deadlineAt: undefined,
        }),
      ],
      resultsByText: new Map([["Addr 2", makeFoundLookup("Addr 2")]]),
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 0,
      },
    });
    expect(harness.ledger.submissions[0]?.status).toBe("released");
    expect(harness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Addr 2"] },
    ]);
  });

  it("fails closed as reconciliation required when provider returns HTTP 202 with failed status", async () => {
    let postCount = 0;
    const realProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: async () => {
        postCount += 1;
        return makeJsonResponse({
          body: { id: "batch_err", status: "failed" },
          status: 202,
        });
      },
    });
    const harness = createRunGeocodeDatasetHarness({
      chains: [
        makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      ],
      providerOverrides: {
        submitBatch: realProvider.submitBatch,
        readBatch: realProvider.readBatch,
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(harness.ledger.submissions[0]?.status).toBe("ambiguous");
    expect(harness.ledger.usageCharges).toBe(0);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expect(postCount).toBe(1);
  });

  it.each([
    {
      label: "single empty wrapped results item",
      chains: [
        makeChain({
          addressKey: "k1",
          levels: [
            { level: 0, text: "Addr 0" },
            { level: 1, text: "Dist 1" },
          ],
        }),
      ],
      readBody: [{ query: { text: "Addr 0" }, results: [] }],
      expectedLookups: 1,
    },
    {
      label: "mixed match and empty wrapped results item",
      chains: [
        makeChain({
          addressKey: "k1",
          levels: [
            { level: 0, text: "Addr 0" },
            { level: 1, text: "Dist 1" },
          ],
        }),
        makeChain({
          addressKey: "k2",
          levels: [
            { level: 0, text: "Addr 2" },
            { level: 1, text: "Dist 2" },
          ],
        }),
      ],
      readBody: [
        {
          query: { text: "Addr 0" },
          lat: -12.04,
          lon: -77.04,
          rank: { confidence: 0.9 },
        },
        { query: { text: "Addr 2" }, results: [] },
      ],
      expectedLookups: 2,
    },
  ])(
    "fails closed without writing misses or issuing fallback POSTs on $label",
    async ({ chains, readBody, expectedLookups }) => {
      let postCount = 0;
      let getCount = 0;
      const realProvider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn: async (_url, init) => {
          if (init?.method === "POST") {
            postCount += 1;
            return makeJsonResponse({
              body: { id: "batch_unverified_miss", status: "pending" },
              status: 202,
            });
          }
          getCount += 1;
          return makeJsonResponse({ body: readBody, status: 200 });
        },
      });
      const harness = createRunGeocodeDatasetHarness({
        chains,
        providerOverrides: {
          submitBatch: realProvider.submitBatch,
          readBatch: realProvider.readBatch,
        },
      });

      const outcome = await harness.run();

      expect(outcome).toEqual({
        status: "failed",
        errorCode: "provider_unavailable",
        result: {
          foundCount: 0,
          notFoundCount: 0,
          lookupCount: expectedLookups,
          remainingCount: expectedLookups,
        },
      });
      expect(postCount).toBe(1);
      expect(getCount).toBe(2);
      expect(harness.ledger.addressesByKey.size).toBe(0);
      expect(harness.savedStates.at(-1)?.resultsByText).toEqual({});
    },
  );
});
