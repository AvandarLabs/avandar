import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import {
  CLAIM_ID,
  collectUnhandledRejections,
  createRunClaimedJobHarness,
  expectFinishedRecord,
  expectStateRecord,
  FINISH_RETRY_BASE_DELAY_MS,
  HEARTBEAT_INTERVAL_MS,
  UNRESPONSIVE_GRACE_MS,
} from "@job-server/workLoop/runClaimedJob/__tests__/runClaimedJob.fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobHandlerContext } from "@job-server/jobHandlers/JobHandler.types";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";

const CLAIM_ID_B = "66666666-6666-4666-8666-666666666666";

describe("runClaimedJob saves, stalled heartbeats, and finish retries", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("serializes concurrent saveState calls in FIFO order and isolates caller mutations", async () => {
    const firstGate = Promise.withResolvers<void>();
    let activeSaves = 0;
    let maxActiveSaves = 0;
    const persistedSnapshots: unknown[] = [];

    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        const firstState = { completedSteps: 1 };
        const secondState = { completedSteps: 2 };
        const firstSave = context.saveState(firstState);
        firstState.completedSteps = 91;
        const secondSave = context.saveState(secondState);
        secondState.completedSteps = 92;
        firstGate.resolve();
        await Promise.all([firstSave, secondSave]);
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });
    jobStore.saveState = async ({ state }) => {
      activeSaves += 1;
      maxActiveSaves = Math.max(maxActiveSaves, activeSaves);
      try {
        if (persistedSnapshots.length === 0) {
          await firstGate.promise;
        }
        persistedSnapshots.push(structuredClone(state));
      } finally {
        activeSaves -= 1;
      }
    };

    await run();
    expect(maxActiveSaves).toBe(1);
    expect(persistedSnapshots).toEqual([
      { completedSteps: 1 },
      { completedSteps: 2 },
    ]);
  });

  it("releases the latest intended state when a save commits then rejects during shutdown", async () => {
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 0 } }),
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        return { status: "succeeded", result: {} };
      },
    });
    jobStore.saveState = async ({ jobId, claimId, state }) => {
      // Simulate DB committing step 1 before the response drops on SIGTERM.
      jobStore.savedStates.push({ jobId, claimId, state });
      shutdownController.abort();
      throw new Error("Connection reset during SIGTERM");
    };

    await run();
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("cannot affect a replacement claimant B when stale A releases after an ambiguous save", async () => {
    let activeClaimId = CLAIM_ID;
    let dbStatus = "running";
    let dbState: unknown = { completedSteps: 0 };

    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({
        claimId: CLAIM_ID,
        state: { completedSteps: 0 },
      }),
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        return { status: "succeeded", result: {} };
      },
    });
    jobStore.saveState = async ({ claimId, state }) => {
      if (claimId === activeClaimId) {
        dbState = state;
      }
      // Worker B reclaims the job and advances its state before A releases.
      activeClaimId = CLAIM_ID_B;
      dbStatus = "running";
      dbState = { completedSteps: 2 };
      shutdownController.abort();
      throw new Error("Save response lost");
    };
    jobStore.release = async ({ jobId, claimId, state }) => {
      jobStore.releasedJobs.push({ jobId, claimId, state });
      if (claimId === activeClaimId && dbStatus === "running") {
        dbStatus = "queued";
        dbState = state;
      }
    };

    await run();
    expect(jobStore.releasedJobs).toEqual([
      {
        jobId: expect.any(String),
        claimId: CLAIM_ID,
        state: { completedSteps: 1 },
      },
    ]);
    expect(activeClaimId).toBe(CLAIM_ID_B);
    expect(dbStatus).toBe("running");
    expect(dbState).toEqual({ completedSteps: 2 });
  });

  it("does not hang shutdown when saveState never settles and ignores late rejection", async () => {
    const hungSave = Promise.withResolvers<void>();
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 0 } }),
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        return { status: "succeeded", result: {} };
      },
    });
    jobStore.saveState = async () => {
      return await hungSave.promise;
    };

    const rejections = await collectUnhandledRejections(async () => {
      const running = run();
      await vi.advanceTimersByTimeAsync(0);
      shutdownController.abort();
      await vi.advanceTimersByTimeAsync(UNRESPONSIVE_GRACE_MS);
      await running;
      hungSave.reject(new Error("Late hung save failure"));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(rejections).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([
      expectStateRecord({ completedSteps: 1 }),
    ]);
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
        await new Promise<void>((resolve) => {
          context.shutdownSignal.addEventListener(
            "abort",
            () => {
              resolve();
            },
            { once: true },
          );
        });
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

  it("runs a queued second saveState even when the first saveState rejects", async () => {
    const writes: unknown[] = [];
    let callCount = 0;
    const { jobStore, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        const first = context.saveState({ completedSteps: 1 }).catch(() => {
          return "failed";
        });
        const second = context.saveState({ completedSteps: 2 });
        expect(await first).toBe("failed");
        await second;
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });
    jobStore.saveState = async ({ state }) => {
      callCount += 1;
      if (callCount === 1) {
        throw new Error("Transient first save failure");
      }
      writes.push(state);
    };

    await run();
    expect(writes).toEqual([{ completedSteps: 2 }]);
  });

  it("finishes a clean handler outcome returned during shutdown with bounded retry", async () => {
    let finishAttempts = 0;
    const { jobStore, shutdownController, run } = createRunClaimedJobHarness({
      handlerRun: async (context) => {
        await new Promise<void>((resolve) => {
          context.shutdownSignal.addEventListener(
            "abort",
            () => {
              resolve();
            },
            { once: true },
          );
        });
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
});
