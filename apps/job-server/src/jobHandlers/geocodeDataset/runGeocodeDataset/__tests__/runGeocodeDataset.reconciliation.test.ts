/**
 * Unit tests for `runGeocodeDataset` checkpoint-vs-ledger conflict detection,
 * undecodable text references, complete-checkpoint write resumption, and
 * preservation of committed rows across failures.
 */
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  BASE_TIME_MS,
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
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

describe("runGeocodeDataset ledger reconciliation conflicts and write resumption", () => {
  it("fails closed on conflicting checkpoint batch ID or state-only batch ID absent from ledger", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const conflictHarness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [
        _makeAcceptedRecord({ providerBatchId: "batch_ledger_id" }),
      ],
      initialState: {
        level: 0,
        batches: [
          {
            submissionId: SUBMISSION_ID_1,
            batchId: "batch_conflicting_state_id",
            texts: ["Addr 1"],
            deadlineAt: DEADLINE_AT,
            retryUsed: false,
          },
        ],
        resultsByText: {},
      },
    });
    const stateOnlyHarness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [],
      initialState: {
        level: 0,
        batches: [
          {
            submissionId: SUBMISSION_ID_1,
            batchId: "batch_state_only",
            texts: ["Addr 1"],
            deadlineAt: DEADLINE_AT,
            retryUsed: false,
          },
        ],
        resultsByText: {},
      },
    });

    await expect(conflictHarness.run()).resolves.toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 1,
      },
    });
    expect(conflictHarness.fakeProvider.postAttempts).toEqual([]);
    expect(conflictHarness.fakeProvider.readBatchIds).toEqual([]);

    await expect(stateOnlyHarness.run()).resolves.toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(stateOnlyHarness.fakeProvider.postAttempts).toEqual([]);
    expect(stateOnlyHarness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("fails closed when ledger textRefs cannot be decoded from the payload dictionary", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [_makeAcceptedRecord({ textRefs: [999] })],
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
    expect(harness.fakeProvider.postAttempts).toEqual([]);
  });

  it("resumes idempotent writes from complete checkpoint results without re-polling and preserves prior rows on failure", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    const resumeWriteHarness = createRunGeocodeDatasetHarness({
      chains,
      initialSubmissions: [
        _makeAcceptedRecord({ textRefs: [0], lookupCount: 1 }),
      ],
      initialState: {
        level: 0,
        batches: [
          {
            submissionId: SUBMISSION_ID_1,
            batchId: "batch_persisted_001",
            texts: ["Addr 1"],
            deadlineAt: DEADLINE_AT,
            retryUsed: false,
          },
        ],
        resultsByText: {
          "Addr 1": makeFoundLookup("Addr 1"),
        },
      },
      resultsByText: new Map([["Addr 2", makeFoundLookup("Addr 2")]]),
    });

    const resumeOutcome = await resumeWriteHarness.run();

    expect(resumeOutcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 0,
      },
    });
    expect(resumeWriteHarness.fakeProvider.readBatchIds).not.toContain(
      "batch_persisted_001",
    );
    expect(resumeWriteHarness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Addr 2"] },
    ]);

    const failingHarness = createRunGeocodeDatasetHarness({
      chains,
      initialAddresses: [
        {
          addressKey: "k1",
          status: "found",
          source: "provider",
          latitude: -12.1,
          longitude: -77.0,
          label: "Committed Row",
        },
      ],
      providerOverrides: {
        submitBatch: async () => {
          throw createGeocodeBatchProviderError({
            code: "geoapify_refused",
            classification: "refused",
          });
        },
      },
    });

    const failOutcome = await failingHarness.run();

    expect(failOutcome).toEqual({
      status: "failed",
      errorCode: "provider_unavailable",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(failingHarness.ledger.addressesByKey.get("k1")).toMatchObject({
      status: "found",
      label: "Committed Row",
    });
  });
});
