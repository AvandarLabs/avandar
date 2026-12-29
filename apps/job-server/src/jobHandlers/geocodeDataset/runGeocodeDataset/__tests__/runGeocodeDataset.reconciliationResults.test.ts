/**
 * Unit tests verifying checkpoint `resultsByText` entries are backed by
 * accepted ledger receipts before writing rows or skipping provider polls.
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

const SUBMISSION_ID_1 = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const SUBMISSION_ID_2 = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";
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

function _makeChains(count: number) {
  return Array.from({ length: count }, (_unused, index) => {
    const label = `Addr ${index}`;
    return makeChain({
      addressKey: `k${index}`,
      levels: [{ level: 0, text: label }],
    });
  });
}

function _makePartialGroupHarness(
  options: Readonly<{
    chains: ReturnType<typeof _makeChains>;
    submissions: readonly GeocodeSubmissionRecord[];
    onMultiRead: () => void;
  }>,
) {
  return createRunGeocodeDatasetHarness({
    chains: options.chains,
    initialSubmissions: options.submissions,
    initialState: {
      level: 0,
      batches: [],
      resultsByText: {
        "Addr 1": makeFoundLookup("Addr 1", { label: "Partial Cache" }),
      },
    },
    providerOverrides: {
      readBatch: async ({ batchId }) => {
        if (batchId === "batch_first_001") {
          return [makeFoundLookup("Addr 0", { label: "Polled 0" })];
        }
        options.onMultiRead();
        return [
          makeFoundLookup("Addr 1", { label: "Polled 1" }),
          makeFoundLookup("Addr 2", { label: "Polled 2" }),
        ];
      },
    },
  });
}

describe("runGeocodeDataset checkpoint resultsByText receipt validation", () => {
  it("fails closed on orphan cached found result when no accepted submission exists", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [],
      initialState: {
        level: 0,
        batches: [],
        resultsByText: { "Addr 1": makeFoundLookup("Addr 1") },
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
    expect(harness.ledger.addressesByKey.size).toBe(0);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("fails closed on orphan cached found result when accepted submissions cover different texts", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [
        _makeAcceptedRecord({ textRefs: [1], lookupCount: 1, firstCount: 1 }),
      ],
      initialState: {
        level: 0,
        batches: [],
        resultsByText: { "Addr 1": makeFoundLookup("Addr 1") },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 2,
      },
    });
    expect(harness.ledger.addressesByKey.size).toBe(0);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("fails closed on orphan cached not_found miss when no accepted submission exists", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [],
      initialState: {
        level: 0,
        batches: [],
        resultsByText: { "Addr 1": makeMissLookup("Addr 1") },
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
    expect(harness.ledger.addressesByKey.size).toBe(0);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("re-polls incomplete multi-text receipt group 1:1 via GET and writes both rows only after complete read", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    let writesBeforePoll = -1;
    const harness = _makePartialGroupHarness({
      chains,
      submissions: [
        _makeAcceptedRecord({
          textRefs: [0, 1],
          lookupCount: 2,
          firstCount: 2,
          providerBatchId: "batch_multi_001",
        }),
      ],
      onMultiRead: () => {
        writesBeforePoll = harness.ledger.addressesByKey.size;
      },
    });

    const outcome = await harness.run();

    expect(writesBeforePoll).toBe(0);
    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.readBatchIds).toEqual(["batch_multi_001"]);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.ledger.addressesByKey.get("k1")?.label).toBe("Polled 1");
    expect(harness.ledger.addressesByKey.get("k2")?.label).toBe("Polled 2");
  });

  it("quarantines partial cached text from an incomplete group so an earlier batch write never persists it early", async () => {
    let k1WrittenBeforeMultiPoll = true;
    const sub1 = _makeAcceptedRecord({
      submissionId: SUBMISSION_ID_1,
      sequenceNo: 0,
      textRefs: [0],
      providerBatchId: "batch_first_001",
    });
    const sub2 = _makeAcceptedRecord({
      submissionId: SUBMISSION_ID_2,
      sequenceNo: 1,
      textRefs: [1, 2],
      lookupCount: 2,
      firstCount: 2,
      providerBatchId: "batch_multi_002",
    });
    const harness = _makePartialGroupHarness({
      chains: _makeChains(3),
      submissions: [sub1, sub2],
      onMultiRead: () => {
        k1WrittenBeforeMultiPoll = harness.ledger.addressesByKey.has("k1");
      },
    });

    const outcome = await harness.run();

    expect(k1WrittenBeforeMultiPoll).toBe(false);
    expect(outcome).toMatchObject({
      status: "succeeded",
      result: { foundCount: 3, lookupCount: 3 },
    });
    expect(harness.fakeProvider.readBatchIds).toEqual([
      "batch_first_001",
      "batch_multi_002",
    ]);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.ledger.addressesByKey.get("k1")?.label).toBe("Polled 1");
    expect(harness.ledger.addressesByKey.get("k2")?.label).toBe("Polled 2");
  });

  it("resumes idempotent writes from complete receipt-backed cache with empty batches without GET", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [
        _makeAcceptedRecord({
          textRefs: [0, 1],
          lookupCount: 2,
          firstCount: 2,
          providerBatchId: "batch_done_001",
        }),
      ],
      initialState: {
        level: 0,
        batches: [],
        resultsByText: {
          "Addr 1": makeFoundLookup("Addr 1", { label: "Cached 1" }),
          "Addr 2": makeFoundLookup("Addr 2", { label: "Cached 2" }),
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.ledger.addressesByKey.get("k1")?.label).toBe("Cached 1");
    expect(harness.ledger.addressesByKey.get("k2")?.label).toBe("Cached 2");
  });
});
