/**
 * Unit tests verifying `runGeocodeDataset` drains all accepted batches in
 * ledger `sequenceNo` order before reserving fresh work across levels.
 */
import {
  BASE_TIME_MS,
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeSubmissionRecord } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const SUBMISSION_ID_0 = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const SUBMISSION_ID_1 = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";
const ACTIVE_DEADLINE_AT = new Date(BASE_TIME_MS + 30 * 60_000).toISOString();
const EXPIRED_DEADLINE_AT = new Date(BASE_TIME_MS - 1_000).toISOString();

function _makeTwoFallbackChains() {
  return [
    makeChain({
      addressKey: "k0",
      levels: [
        { level: 0, text: "Addr 0" },
        { level: 1, text: "Fallback 0" },
      ],
    }),
    makeChain({
      addressKey: "k1",
      levels: [
        { level: 0, text: "Addr 1" },
        { level: 1, text: "Fallback 1" },
      ],
    }),
  ];
}

function _makeResumedAcceptedSubmissions(
  fallbackDeadlineAt: string,
): GeocodeSubmissionRecord[] {
  return [
    {
      submissionId: SUBMISSION_ID_0,
      sequenceNo: 0,
      level: 0,
      textRefs: [0],
      lookupCount: 1,
      firstCount: 1,
      status: "accepted",
      providerBatchId: "batch_l0_0",
      deadlineAt: ACTIVE_DEADLINE_AT,
      retryUsed: false,
    },
    {
      submissionId: SUBMISSION_ID_1,
      sequenceNo: 1,
      level: 1,
      textRefs: [1],
      lookupCount: 1,
      firstCount: 0,
      status: "accepted",
      providerBatchId: "batch_l1_0",
      deadlineAt: fallbackDeadlineAt,
      retryUsed: false,
    },
  ];
}

describe("runGeocodeDataset sequence-ordered accepted batch draining", () => {
  it("drains an unexpired level-1 accepted batch before hitting level-0 daily capacity with zero POSTs", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeTwoFallbackChains(),
      dailyLookupCeiling: 2,
      initialDailyUsed: 2,
      initialState: {
        level: 1,
        batches: [],
        resultsByText: { "Addr 0": makeMissLookup("Addr 0") },
      },
      initialSubmissions: _makeResumedAcceptedSubmissions(ACTIVE_DEADLINE_AT),
      providerOverrides: {
        readBatch: async ({ batchId }) => {
          return batchId === "batch_l1_0"
            ? [makeFoundLookup("Fallback 0")]
            : [];
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "daily_capacity_reached",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 1,
      },
    });
    expect(harness.fakeProvider.readBatchIds).toEqual(["batch_l1_0"]);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.ledger.addressesByKey.get("k0")?.status).toBe("found");
  });

  it("polls an existing level-1 accepted batch strictly before reserving or posting fresh level-0 work", async () => {
    const order: string[] = [];
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeTwoFallbackChains(),
      dailyLookupCeiling: 10,
      monthlyAllowance: 10,
      initialDailyUsed: 2,
      initialMonthlyUsed: 1,
      initialState: {
        level: 1,
        batches: [],
        resultsByText: { "Addr 0": makeMissLookup("Addr 0") },
      },
      initialSubmissions: _makeResumedAcceptedSubmissions(ACTIVE_DEADLINE_AT),
      storeHooks: {
        onReserve: (params) => {
          order.push(`reserve:L${params.level}`);
          return undefined;
        },
      },
      providerOverrides: {
        submitBatch: async (request) => {
          order.push(`post:${request.texts.join(",")}`);
          return { batchId: "batch_new_l0" };
        },
        readBatch: async ({ batchId }) => {
          order.push(`get:${batchId}`);
          const text = batchId === "batch_l1_0" ? "Fallback 0" : "Addr 1";
          return [makeFoundLookup(text)];
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 0,
        lookupCount: 3,
        remainingCount: 0,
      },
    });
    expect(order).toEqual([
      "get:batch_l1_0",
      "reserve:L0",
      "post:Addr 1",
      "get:batch_new_l0",
    ]);
  });

  it("fails closed as provider_unavailable with zero GETs and zero POST replays when level-1 deadline expired", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeTwoFallbackChains(),
      dailyLookupCeiling: 10,
      monthlyAllowance: 10,
      initialDailyUsed: 2,
      initialMonthlyUsed: 1,
      initialState: {
        level: 1,
        batches: [],
        resultsByText: { "Addr 0": makeMissLookup("Addr 0") },
      },
      initialSubmissions: _makeResumedAcceptedSubmissions(EXPIRED_DEADLINE_AT),
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "provider_unavailable",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 2,
      },
    });
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
  });
});
