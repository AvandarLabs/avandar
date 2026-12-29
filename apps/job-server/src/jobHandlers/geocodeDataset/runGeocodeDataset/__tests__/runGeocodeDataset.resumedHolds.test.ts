/**
 * Unit tests for `runGeocodeDataset` resuming with existing `reserved` holds
 * (including level-1 holds while blocked level-0 chains exist), reserved
 * lookup-count validation, and ambiguous settlement returning an accepted
 * receipt.
 */
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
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
const DEADLINE_AT = new Date(BASE_TIME_MS + 30 * 60_000).toISOString();

function _makeSubmission(
  overrides: Readonly<Partial<GeocodeSubmissionRecord>>,
): GeocodeSubmissionRecord {
  return {
    submissionId: SUBMISSION_ID_0,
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

describe("runGeocodeDataset resumed reserved holds and ledger edge cases", () => {
  it("dispatches a resumed level-1 reserved hold at level 1 without hijacking level 0 checkpoints or logs", async () => {
    const chains = [
      makeChain({
        addressKey: "k-fallback-ready",
        levels: [
          { level: 0, text: "Addr 0" },
          { level: 1, text: "Dist 0" },
        ],
      }),
      makeChain({
        addressKey: "k-blocked-l0",
        levels: [
          { level: 0, text: "Addr 1" },
          { level: 1, text: "Dist 1" },
        ],
      }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      monthlyAllowance: 1,
      initialMonthlyUsed: 1,
      initialState: {
        level: 1,
        batches: [],
        resultsByText: { "Addr 0": makeMissLookup("Addr 0") },
      },
      initialSubmissions: [
        _makeSubmission({
          submissionId: SUBMISSION_ID_0,
          sequenceNo: 0,
          level: 0,
          textRefs: [0],
          lookupCount: 1,
          firstCount: 1,
          status: "accepted",
          providerBatchId: "batch_l0_done",
        }),
        _makeSubmission({
          submissionId: SUBMISSION_ID_1,
          sequenceNo: 1,
          level: 1,
          textRefs: [1],
          lookupCount: 1,
          firstCount: 0,
          status: "reserved",
          providerBatchId: undefined,
          deadlineAt: undefined,
        }),
      ],
      resultsByText: new Map([["Dist 0", makeFoundLookup("Dist 0")]]),
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 1,
        stoppedReason: "allowance_reached",
      },
    });
    const batchCheckpoints = harness.savedStates.filter((saved) => {
      return saved.batches.some((batch) => {
        return batch.submissionId === SUBMISSION_ID_1;
      });
    });
    expect(batchCheckpoints.length).toBeGreaterThan(0);
    expect(
      batchCheckpoints.every((saved) => {
        return saved.level === 1;
      }),
    ).toBe(true);
    expect(harness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Dist 0"] },
    ]);
  });

  it("finishes a resumed level-1 reserved hold at level 1 then completes reopened level-0 work cleanly", async () => {
    const chains = [
      makeChain({
        addressKey: "k-fallback-ready",
        levels: [
          { level: 0, text: "Addr 0" },
          { level: 1, text: "Dist 0" },
        ],
      }),
      makeChain({
        addressKey: "k-reopened-l0",
        levels: [{ level: 0, text: "Addr 1" }],
      }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      monthlyAllowance: 10,
      initialMonthlyUsed: 1,
      initialState: {
        level: 1,
        batches: [],
        resultsByText: { "Addr 0": makeMissLookup("Addr 0") },
      },
      initialSubmissions: [
        _makeSubmission({
          submissionId: SUBMISSION_ID_0,
          sequenceNo: 0,
          level: 0,
          textRefs: [0],
          lookupCount: 1,
          firstCount: 1,
          status: "accepted",
          providerBatchId: "batch_l0_done",
        }),
        _makeSubmission({
          submissionId: SUBMISSION_ID_1,
          sequenceNo: 1,
          level: 1,
          textRefs: [1],
          lookupCount: 1,
          firstCount: 0,
          status: "reserved",
          providerBatchId: undefined,
          deadlineAt: undefined,
        }),
      ],
      resultsByText: new Map([
        ["Dist 0", makeFoundLookup("Dist 0")],
        ["Addr 1", makeFoundLookup("Addr 1")],
      ]),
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
    const l1BatchState = harness.savedStates.find((saved) => {
      return saved.batches.some((batch) => {
        return batch.submissionId === SUBMISSION_ID_1;
      });
    });
    expect(l1BatchState?.level).toBe(1);
    const l0BatchState = harness.savedStates.find((saved) => {
      return saved.batches.some((batch) => {
        return batch.texts.includes("Addr 1");
      });
    });
    expect(l0BatchState?.level).toBe(0);
  });

  it("fails closed when a reserved ledger row has lookupCount mismatched with textRefs", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [
        _makeSubmission({
          status: "reserved",
          textRefs: [0],
          lookupCount: 2,
          providerBatchId: undefined,
          deadlineAt: undefined,
        }),
      ],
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
  });

  it("updates lookupCount when ambiguous settle observes an already-accepted receipt", async () => {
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
      storeHooks: {
        onSettle: (params) => {
          if (params.verdict === "ambiguous") {
            return Promise.resolve({
              kind: "accepted",
              batchId: "batch_reconciled_concurrently",
              deadlineAt: DEADLINE_AT,
              lookupCount: 1,
            });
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
        lookupCount: 1,
        remainingCount: 1,
      },
    });
  });

  it("releases a stale level-0 reserved hold when level 0 has no pending refs so level 1 completes", async () => {
    const chains = [
      makeChain({
        addressKey: "k-covered-l0",
        levels: [{ level: 0, text: "Manual Addr 0" }],
      }),
      makeChain({
        addressKey: "k-sparse-l1",
        levels: [{ level: 1, text: "Sparse District 1" }],
      }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialAddresses: [
        {
          addressKey: "k-covered-l0",
          status: "found",
          source: "manual",
          latitude: -12.05,
          longitude: -77.05,
          label: "Manual L0 Row",
        },
      ],
      initialSubmissions: [
        _makeSubmission({
          submissionId: SUBMISSION_ID_0,
          sequenceNo: 0,
          level: 0,
          textRefs: [0],
          lookupCount: 1,
          firstCount: 1,
          status: "reserved",
          providerBatchId: undefined,
          deadlineAt: undefined,
        }),
      ],
      resultsByText: new Map([
        ["Sparse District 1", makeFoundLookup("Sparse District 1")],
      ]),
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
      { batchId: "batch_1", texts: ["Sparse District 1"] },
    ]);
  });
});
