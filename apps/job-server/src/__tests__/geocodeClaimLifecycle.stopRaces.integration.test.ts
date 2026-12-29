/**
 * Integration tests exercising `runClaimedJob` + `runGeocodeDataset` +
 * `submitAuthorizedBatch` across all five dispatch stop-race probes:
 * cancellation before post-POST heartbeat (acceptance and refusal), stale
 * settings during POST, shutdown during pending live settle, and same-attempt
 * replacement takeover in both receipt arrival orders.
 */
import {
  createClaimLifecycleHarness,
  expectNoSensitiveLifecycleLeaks,
  makeGeocodeClaim,
  SENTINEL_ADDRESS,
  SENTINEL_LABEL,
} from "@job-server/__tests__/geocodeClaimLifecycle.fixtures";
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  BASE_TIME_MS,
  CLAIM_ID_B,
  makeFoundLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { HEARTBEAT_INTERVAL_MS } from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GeocodeSettlementOutcome } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const SUCCEEDED_SINGLE_OUTCOME = {
  status: "succeeded" as const,
  result: {
    foundCount: 1,
    notFoundCount: 0,
    lookupCount: 1,
    remainingCount: 0,
  },
};

describe("geocodeClaimLifecycle dispatch stop-race probes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_TIME_MS);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("probe 1: cancel during POST with acceptance before heartbeat reconciles accepted once and stops with zero follow-on work", async () => {
    const inFlightPost = Promise.withResolvers<{ batchId: string }>();
    const harness = createClaimLifecycleHarness({
      submitBatch: () => {
        return inFlightPost.promise;
      },
    });

    const run = harness.runClaim();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    harness.jobStore.isJobStillRunning = false;
    const eventsBeforeResolve = harness.ledger.events.length;
    inFlightPost.resolve({ batchId: "batch_cancel_before_hb" });
    await run;

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expect(harness.ledger.events).toHaveLength(eventsBeforeResolve);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.submissions[0]?.providerBatchId).toBe(
      "batch_cancel_before_hb",
    );
    expect(harness.ledger.usageCharges).toBe(1);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("probe 2: cancel during POST with certified refusal before heartbeat reconciles refused with zero charges", async () => {
    const inFlightPost = Promise.withResolvers<{ batchId: string }>();
    const harness = createClaimLifecycleHarness({
      submitBatch: () => {
        return inFlightPost.promise;
      },
    });

    const run = harness.runClaim();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    harness.jobStore.isJobStillRunning = false;
    const eventsBeforeReject = harness.ledger.events.length;
    inFlightPost.reject(
      createGeocodeBatchProviderError({
        code: "geoapify_refused",
        classification: "refused",
      }),
    );
    await run;

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expect(harness.ledger.events).toHaveLength(eventsBeforeReject);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expect(harness.ledger.submissions[0]?.status).toBe("refused");
    expect(harness.ledger.usageCharges).toBe(0);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("probe 3: stale settings during POST finishes geocoding_settings_changed while preserving accepted receipt", async () => {
    const harness = createClaimLifecycleHarness({
      hooks: {
        onSettle: () => {
          harness.ledger.isStale = true;
          return undefined;
        },
      },
    });

    await harness.runClaim();

    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.usageCharges).toBe(1);
    expect(harness.jobStore.finishedJobs[0]?.outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_settings_changed",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 1,
      },
    });
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("probe 4: shutdown while live settle hangs releases cleanly while observer commits accepted receipt", async () => {
    const shutdown = new AbortController();
    const pendingSettle = Promise.withResolvers<never>();
    const harness = createClaimLifecycleHarness({
      hooks: {
        onSettle: () => {
          queueMicrotask(() => {
            shutdown.abort();
          });
          return pendingSettle.promise;
        },
      },
    });

    await harness.runClaim({ shutdownSignal: shutdown.signal });

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toHaveLength(1);
    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.usageCharges).toBe(1);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("probe 5a: same-attempt takeover by claim B when POST resolves before claim A heartbeat", async () => {
    const inFlightPost = Promise.withResolvers<{ batchId: string }>();
    const harness = createClaimLifecycleHarness({
      submitBatch: () => {
        return inFlightPost.promise;
      },
      readBatch: async () => {
        return [makeFoundLookup(SENTINEL_ADDRESS, { label: SENTINEL_LABEL })];
      },
    });

    const runA = harness.runClaim();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    harness.ledger.activeClaimId = CLAIM_ID_B;
    harness.jobStore.isJobStillRunning = false;
    const eventsAtTakeover = harness.ledger.events.length;
    inFlightPost.resolve({ batchId: "batch_takeover_before_hb" });
    await runA;

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expect(harness.ledger.events).toHaveLength(eventsAtTakeover);
    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.usageCharges).toBe(1);

    harness.jobStore.isJobStillRunning = true;
    const claimB = makeGeocodeClaim({
      payload: harness.payload,
      claimId: CLAIM_ID_B,
      attemptCount: 1,
    });
    await harness.runClaim({ claimedJob: claimB });

    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.fakeProvider.readBatchIds).toEqual([
      "batch_takeover_before_hb",
    ]);
    expect(harness.ledger.usageCharges).toBe(1);
    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: claimB.job.id,
        claimId: CLAIM_ID_B,
        outcome: SUCCEEDED_SINGLE_OUTCOME,
      },
    ]);
  });

  it("probe 5b: same-attempt takeover by claim B when POST resolves after claim A abort within 5s grace", async () => {
    const inFlightPost = Promise.withResolvers<{ batchId: string }>();
    const harness = createClaimLifecycleHarness({
      submitBatch: () => {
        return inFlightPost.promise;
      },
      readBatch: async () => {
        return [makeFoundLookup(SENTINEL_ADDRESS, { label: SENTINEL_LABEL })];
      },
    });

    const runA = harness.runClaim();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    harness.ledger.activeClaimId = CLAIM_ID_B;
    harness.jobStore.isJobStillRunning = false;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
    await runA;

    await vi.advanceTimersByTimeAsync(1_000);
    inFlightPost.resolve({ batchId: "batch_takeover_after_abort" });
    await Promise.resolve();
    await Promise.resolve();

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.usageCharges).toBe(1);

    harness.jobStore.isJobStillRunning = true;
    const claimB = makeGeocodeClaim({
      payload: harness.payload,
      claimId: CLAIM_ID_B,
      attemptCount: 1,
    });
    await harness.runClaim({ claimedJob: claimB });

    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.fakeProvider.readBatchIds).toEqual([
      "batch_takeover_after_abort",
    ]);
    expect(harness.ledger.usageCharges).toBe(1);
    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: claimB.job.id,
        claimId: CLAIM_ID_B,
        outcome: SUCCEEDED_SINGLE_OUTCOME,
      },
    ]);
  });

  it("stops immediately without finish or release when stale inspect returns lost while receiptSink is still pending", async () => {
    const deferredReceipt = Promise.withResolvers<GeocodeSettlementOutcome>();
    let isReceiptSettled = false;
    const harness = createClaimLifecycleHarness({
      hooks: {
        onSettle: () => {
          harness.ledger.isStale = true;
          return undefined;
        },
        onInspect: () => {
          if (harness.ledger.isStale) {
            harness.ledger.activeClaimId = CLAIM_ID_B;
          }
          return undefined;
        },
      },
    });
    harness.ledger.reconcile = () => {
      return deferredReceipt.promise.then((value) => {
        isReceiptSettled = true;
        return value;
      });
    };

    await harness.runClaim();

    expect(isReceiptSettled).toBe(false);
    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("stops immediately without finish or release when isJobStillRunning becomes false while receiptSink is still pending", async () => {
    const inFlightPost = Promise.withResolvers<{ batchId: string }>();
    const deferredReceipt = Promise.withResolvers<GeocodeSettlementOutcome>();
    let isReceiptSettled = false;
    const harness = createClaimLifecycleHarness({
      submitBatch: () => {
        return inFlightPost.promise;
      },
    });
    harness.ledger.reconcile = () => {
      return deferredReceipt.promise.then((value) => {
        isReceiptSettled = true;
        return value;
      });
    };

    const run = harness.runClaim();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    harness.jobStore.isJobStillRunning = false;
    inFlightPost.resolve({ batchId: "batch_cancel_pending_receipt" });
    await run;

    expect(isReceiptSettled).toBe(false);
    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });
});
