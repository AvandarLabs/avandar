/**
 * Integration tests exercising `runClaimedJob` together with
 * `runGeocodeDataset`, `submitAuthorizedBatch`, `GeocodeDatasetJobParsers`,
 * `createFakeJobStore`, and compare-and-set claim fencing across ownership
 * loss, release/reclaim, stale takeover, inactivity resets, and privacy.
 */
import {
  createClaimLifecycleHarness,
  expectNoSensitiveLifecycleLeaks,
  makeGeocodeClaim,
  SENTINEL_ADDRESS,
  SENTINEL_LABEL,
} from "@job-server/__tests__/geocodeClaimLifecycle.fixtures";
import {
  BASE_TIME_MS,
  CLAIM_ID_A,
  CLAIM_ID_B,
  makeChain,
  makeFoundLookup,
  makeMissLookup,
  makePayload,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import {
  HANDLER_INACTIVITY_TIMEOUT_MS,
  HEARTBEAT_INTERVAL_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const TWENTY_MINUTES_MS = 20 * 60_000;

describe("geocodeClaimLifecycle integration", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_TIME_MS);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stops without finish or release when store.isJobStillRunning becomes false", async () => {
    const harness = createClaimLifecycleHarness();
    harness.jobStore.isJobStillRunning = false;

    await harness.runClaim();

    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("releases latest state on shutdown without consuming an attempt and completes on equal-attempt reclaim with claim B", async () => {
    let activeClaimRef = CLAIM_ID_A;
    const harness = createClaimLifecycleHarness({
      readBatch: async ({ batchId, signal }) => {
        if (batchId === "batch_1" && activeClaimRef === CLAIM_ID_A) {
          await new Promise<void>((resolve) => {
            signal?.addEventListener(
              "abort",
              () => {
                resolve();
              },
              { once: true },
            );
          });
          return undefined;
        }
        return [makeFoundLookup(SENTINEL_ADDRESS, { label: SENTINEL_LABEL })];
      },
    });
    const shutdownA = new AbortController();

    const runA = harness.runClaim({ shutdownSignal: shutdownA.signal });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    shutdownA.abort();
    await runA;

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toHaveLength(1);

    activeClaimRef = CLAIM_ID_B;
    harness.ledger.activeClaimId = CLAIM_ID_B;
    const claimB = makeGeocodeClaim({
      payload: harness.payload,
      claimId: CLAIM_ID_B,
      state: harness.jobStore.releasedJobs[0]!.state,
      attemptCount: 1,
    });
    await harness.runClaim({ claimedJob: claimB });

    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.ledger.usageCharges).toBe(1);
    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: claimB.job.id,
        claimId: CLAIM_ID_B,
        outcome: {
          status: "succeeded",
          result: {
            foundCount: 1,
            notFoundCount: 0,
            lookupCount: 1,
            remainingCount: 0,
          },
        },
      },
    ]);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("blocks stale claim A after >2-minute takeover by claim B and reconciles in-flight POST once after cancellation", async () => {
    const inFlightPost = Promise.withResolvers<{ batchId: string }>();
    const harness = createClaimLifecycleHarness({
      submitBatch: () => {
        return inFlightPost.promise;
      },
    });

    const runA = harness.runClaim();
    await vi.advanceTimersByTimeAsync(120_000);
    harness.ledger.activeClaimId = CLAIM_ID_B;
    harness.ledger.isPayloadDeleted = true;
    harness.jobStore.isJobStillRunning = false;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
    await runA;

    await vi.advanceTimersByTimeAsync(1_000);
    inFlightPost.resolve({ batchId: "batch_reconciled_after_cancel" });
    await Promise.resolve();
    await Promise.resolve();

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.ledger.reconcileEvents).toEqual([
      {
        submissionId: harness.ledger.submissions[0]!.submissionId,
        verdict: "accepted",
        batchId: "batch_reconciled_after_cancel",
      },
    ]);
    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.usageCharges).toBe(1);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("resets the 35-minute inactivity timer across two 20-minute batches while 15s heartbeats alone time out to gave_up", async () => {
    const payload = makePayload([
      makeChain({
        addressKey: "k-two-round",
        levels: [
          { level: 0, text: "Slow Addr 0" },
          { level: 1, text: "Slow Area 1" },
        ],
      }),
    ]);
    const startedAt = new Map<string, number>();
    let seq = 0;
    const slowHarness = createClaimLifecycleHarness({
      payload,
      submitBatch: async () => {
        seq += 1;
        const batchId = `slow_batch_${seq}`;
        startedAt.set(batchId, Date.now());
        return { batchId };
      },
      readBatch: async ({ batchId }) => {
        if (Date.now() - (startedAt.get(batchId) ?? 0) < TWENTY_MINUTES_MS) {
          return undefined;
        }
        return batchId === "slow_batch_1"
          ? [makeMissLookup("Slow Addr 0")]
          : [makeFoundLookup("Slow Area 1")];
      },
    });

    const slowRun = slowHarness.runClaim();
    await vi.advanceTimersByTimeAsync(45 * 60_000);
    await slowRun;

    expect(slowHarness.jobStore.finishedJobs[0]?.outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 0,
      },
    });

    const hungHarness = createClaimLifecycleHarness({
      payload,
      attemptCount: 3,
      submitBatch: async () => {
        return await new Promise(() => {});
      },
    });
    const hungRun = hungHarness.runClaim();
    await vi.advanceTimersByTimeAsync(
      HANDLER_INACTIVITY_TIMEOUT_MS + UNRESPONSIVE_HANDLER_GRACE_MS,
    );
    await hungRun;

    expect(hungHarness.jobStore.heartbeats.length).toBeGreaterThan(100);
    expect(hungHarness.jobStore.finishedJobs[0]?.outcome).toEqual({
      status: "failed",
      errorCode: "gave_up",
    });
  });

  it("finishes with geocoding_settings_changed when binding turns stale after provider response", async () => {
    const harness = createClaimLifecycleHarness({
      hooks: {
        onUpsert: () => {
          harness.ledger.isStale = true;
          return undefined;
        },
      },
    });

    await harness.runClaim();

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
    expect(harness.ledger.addressesByKey.size).toBe(0);
    expectNoSensitiveLifecycleLeaks({
      logger: harness.logger,
      jobStore: harness.jobStore,
    });
  });

  it("reports final covered progress before finish on reclaimed all-covered job with empty checkpoint", async () => {
    const payload = makePayload([
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ]);
    const harness = createClaimLifecycleHarness({ payload });
    harness.ledger.addressesByKey.set("k1", {
      addressKey: "k1",
      status: "found",
      source: "provider",
      latitude: -12.1,
      longitude: -77.0,
      label: "Found 1",
    });
    harness.ledger.addressesByKey.set("k2", {
      addressKey: "k2",
      status: "not_found",
      source: "provider",
    });
    harness.ledger.activeClaimId = CLAIM_ID_B;
    const events: string[] = [];
    const baseHeartbeat = harness.jobStore.heartbeat;
    harness.jobStore.heartbeat = async (heartbeatOptions) => {
      events.push(
        `heartbeat:${heartbeatOptions.progressCurrent}/${heartbeatOptions.progressTotal}`,
      );
      return baseHeartbeat(heartbeatOptions);
    };
    const baseFinish = harness.jobStore.finish;
    harness.jobStore.finish = async (finishOptions) => {
      events.push(`finish:${finishOptions.outcome.status}`);
      return baseFinish(finishOptions);
    };
    const claimB = makeGeocodeClaim({
      payload,
      claimId: CLAIM_ID_B,
      state: {},
      attemptCount: 2,
    });

    await harness.runClaim({ claimedJob: claimB });

    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expect(events).toEqual(["heartbeat:2/2", "finish:succeeded"]);
    expect(harness.jobStore.heartbeats).toEqual([
      {
        jobId: claimB.job.id,
        claimId: CLAIM_ID_B,
        progressCurrent: 2,
        progressTotal: 2,
      },
    ]);
    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: claimB.job.id,
        claimId: CLAIM_ID_B,
        outcome: {
          status: "succeeded",
          result: {
            foundCount: 1,
            notFoundCount: 1,
            lookupCount: 0,
            remainingCount: 0,
          },
        },
      },
    ]);
  });

  it("stops without calling finish when final heartbeat returns false on reclaimed all-covered job", async () => {
    const payload = makePayload([
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ]);
    const harness = createClaimLifecycleHarness({ payload });
    harness.ledger.addressesByKey.set("k1", {
      addressKey: "k1",
      status: "found",
      source: "provider",
      latitude: -12.1,
      longitude: -77.0,
      label: "Found 1",
    });
    harness.ledger.addressesByKey.set("k2", {
      addressKey: "k2",
      status: "not_found",
      source: "provider",
    });
    harness.ledger.activeClaimId = CLAIM_ID_B;
    const baseHeartbeat = harness.jobStore.heartbeat;
    harness.jobStore.heartbeat = async (heartbeatOptions) => {
      await baseHeartbeat(heartbeatOptions);
      return !(
        heartbeatOptions.progressCurrent === 2 &&
        heartbeatOptions.progressTotal === 2
      );
    };
    const claimB = makeGeocodeClaim({
      payload,
      claimId: CLAIM_ID_B,
      state: {},
      attemptCount: 2,
    });

    await harness.runClaim({ claimedJob: claimB });

    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
    expect(harness.jobStore.heartbeats).toContainEqual({
      jobId: claimB.job.id,
      claimId: CLAIM_ID_B,
      progressCurrent: 2,
      progressTotal: 2,
    });
    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
  });
});
