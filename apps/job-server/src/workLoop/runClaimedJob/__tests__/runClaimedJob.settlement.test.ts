import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import {
  CLAIM_ID,
  createRunClaimedJobHarness,
  createStubGeocodeDatasetStore,
  expectFinishedRecord,
  expectStateRecord,
  FINISH_RETRY_BASE_DELAY_MS,
  HEARTBEAT_INTERVAL_MS,
  waitForAbort,
} from "@job-server/workLoop/runClaimedJob/__tests__/runClaimedJob.fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobHandlerContext } from "@job-server/jobHandlers/JobHandler.types";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";

describe("runClaimedJob stalled heartbeats and settlement retries", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("unblocks reportProgress waiting behind a stalled heartbeat on shutdown and releases", async () => {
    const stalledHeartbeat = Promise.withResolvers<boolean>();
    let capturedProgressResult: boolean | undefined;
    let capturedContext: JobHandlerContext<NoopPayload, NoopState> | undefined;
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 1 } }),
      handlerRun: async (context) => {
        capturedContext = context;
        await new Promise<void>((resolve) => {
          setTimeout(resolve, HEARTBEAT_INTERVAL_MS + 1_000);
        });
        capturedProgressResult = await context.reportProgress({
          current: 2,
          total: 4,
        });
        return { status: "cancelled" };
      },
    });
    jobStore.heartbeat = async () => {
      return await stalledHeartbeat.promise;
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS + 1_000);
    shutdownController.abort();
    await running;

    expect(capturedProgressResult).toBe(false);
    expect(capturedContext?.shutdownSignal.aborted).toBe(true);
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("retries transient finish errors with bounded backoff under the same claimId", async () => {
    let finishAttempts = 0;
    const seenClaimIds: string[] = [];
    const { jobStore, run } = createRunClaimedJobHarness();
    const recordFinish = jobStore.finish;
    jobStore.finish = async (params) => {
      finishAttempts += 1;
      seenClaimIds.push(params.claimId);
      if (finishAttempts < 3) {
        throw Object.assign(new Error("Transient finish blip"), {
          code: "57P01",
        });
      }
      await recordFinish(params);
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(0);
    expect(finishAttempts).toBe(1);
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS - 1);
    expect(finishAttempts).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(finishAttempts).toBe(2);
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS * 2 - 1);
    expect(finishAttempts).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    await running;

    expect(finishAttempts).toBe(3);
    expect(seenClaimIds).toEqual([CLAIM_ID, CLAIM_ID, CLAIM_ID]);
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "succeeded",
        result: { completedSteps: 2 },
      }),
    ]);
  });

  it("rejects cleanly after exhausting finish retry attempts", async () => {
    let finishAttempts = 0;
    const { jobStore, run } = createRunClaimedJobHarness();
    jobStore.finish = async () => {
      finishAttempts += 1;
      throw Object.assign(new Error("Persistent DB failure"), {
        code: "57P01",
      });
    };

    const running = run().catch((error: unknown) => {
      return error;
    });
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS * 3);
    const error = await running;

    expect(finishAttempts).toBe(3);
    expect(error).toMatchObject({ code: "57P01" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("retries transient release errors during shutdown with a non-aborted signal", async () => {
    let releaseAttempts = 0;
    const signalStates: boolean[] = [];
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 1 } }),
      handlerRun: async (context) => {
        await waitForAbort(context.shutdownSignal);
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });
    const recordRelease = jobStore.release;
    jobStore.release = async (params) => {
      releaseAttempts += 1;
      signalStates.push(params.signal?.aborted ?? false);
      if (releaseAttempts === 1) {
        throw Object.assign(new Error("Transient release error"), {
          code: "57P01",
        });
      }
      await recordRelease(params);
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(0);
    shutdownController.abort();
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS);
    await running;

    expect(releaseAttempts).toBe(2);
    expect(signalStates).toEqual([false, false]);
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
  });

  it("finishes a clean handler outcome returned during shutdown with bounded retry", async () => {
    let finishAttempts = 0;
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        await waitForAbort(context.shutdownSignal);
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });
    const recordFinish = jobStore.finish;
    jobStore.finish = async (params) => {
      finishAttempts += 1;
      expect(params.signal?.aborted).toBe(false);
      if (finishAttempts === 1) {
        throw Object.assign(new Error("Transient finish error"), {
          code: "57P01",
        });
      }
      await recordFinish(params);
    };

    const running = run();
    await vi.advanceTimersByTimeAsync(0);
    shutdownController.abort();
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS);
    await running;

    expect(finishAttempts).toBe(2);
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "succeeded",
        result: { completedSteps: 2 },
      }),
    ]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("finishes with geocoding_settings_changed when scoped store reports stale while still owning the claim", async () => {
    let signalAbortedAfterStale: boolean | undefined;
    const { jobStore, run } = createRunClaimedJobHarness({
      bindGeocodeRun: () => {
        return createStubGeocodeDatasetStore({
          inspect: async () => {
            return {
              kind: "stale",
              foundCount: 0,
              notFoundCount: 0,
              lookupCount: 0,
            };
          },
        });
      },
      handlerRun: async (context) => {
        const inspected = await context.geocodeStore?.inspect();
        signalAbortedAfterStale = context.shutdownSignal.aborted;
        if (inspected?.kind === "stale") {
          return { status: "failed", errorCode: "geocoding_settings_changed" };
        }
        return { status: "succeeded", result: {} };
      },
    });

    await run();
    expect(signalAbortedAfterStale).toBe(false);
    expect(jobStore.finishedJobs).toEqual([
      expectFinishedRecord({
        status: "failed",
        errorCode: "geocoding_settings_changed",
      }),
    ]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("calls neither finish nor release after scoped ownership loss even when shutdown aborts before settlement", async () => {
    const observed = { kind: "", aborted: false };
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      bindGeocodeRun: ({ onLost }) => {
        return createStubGeocodeDatasetStore({
          authorize: async () => {
            onLost();
            return { kind: "lost" };
          },
        });
      },
      handlerRun: async (context) => {
        const authorized = await context.geocodeStore?.authorize({
          submissionId: "77777777-7777-4777-8777-777777777777",
          dailyCeiling: 2400,
        });
        observed.kind = authorized?.kind ?? "";
        observed.aborted = context.shutdownSignal.aborted;
        shutdownController.abort();
        return { status: "succeeded", result: { completedSteps: 1 } };
      },
    });

    await run();
    expect(observed).toEqual({ kind: "lost", aborted: true });
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
  });

  it("logs only allowlisted GeocodeStoreError fields when a scoped store call rejects", async () => {
    const { logger, run } = createRunClaimedJobHarness({
      bindGeocodeRun: () => {
        return createStubGeocodeDatasetStore({
          inspect: async () => {
            throw createGeocodeStoreError("rpc_failed");
          },
        });
      },
      handlerRun: async (context) => {
        await context.geocodeStore?.inspect();
        return { status: "succeeded", result: {} };
      },
    });

    await run();
    expect(logger.entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        details: expect.objectContaining({
          errorName: "GeocodeStoreError",
          errorCode: "rpc_failed",
        }),
      }),
    );
    expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
  });
});
