import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import {
  CLAIM_ID,
  createWorkLoopHarness,
  expectSafeErrorLog,
  getFinishedJobIdsFromStore,
  IDLE_POLL_INTERVAL_MS,
  JOB_ID_1,
  JOB_ID_2,
  makeAbortableRun,
  makeCodedTestError,
  makeTestJob,
  makeUnparseableClaim,
  UNPARSEABLE_CLAIM_ID,
} from "@job-server/workLoop/createWorkLoop/__tests__/createWorkLoop.fixtures";
import {
  CLAIM_NEXT_TIMEOUT_MS,
  FINISH_RETRY_BASE_DELAY_MS,
  HANDLER_INACTIVITY_TIMEOUT_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClaimNextResult } from "@job-server/jobStore/JobStore.types";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";

async function _collectUnhandledRejections(
  run: () => Promise<void>,
): Promise<unknown[]> {
  const rejections: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    rejections.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await Promise.resolve();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return rejections;
}

describe("createWorkLoop resilience, wake semantics, and shutdown errors", () => {
  const activeLoops: WorkLoop[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(async () => {
    await Promise.all(
      activeLoops.splice(0).map((loop) => {
        return loop.shutdown().catch(() => {});
      }),
    );
    vi.useRealTimers();
  });

  it("advances immediately to the next queued job after a hung handler times out", async () => {
    const hungJobGate = Promise.withResolvers<never>();
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1), makeTestJob(JOB_ID_2)],
      handlerRun: async (context) => {
        if (context.job.id === JOB_ID_1) {
          return await hungJobGate.promise;
        }
        return { status: "succeeded", result: { completedSteps: 2 } };
      },
    });

    const rejections = await _collectUnhandledRejections(async () => {
      workLoop.start();
      await vi.advanceTimersByTimeAsync(
        HANDLER_INACTIVITY_TIMEOUT_MS + UNRESPONSIVE_HANDLER_GRACE_MS,
      );
      hungJobGate.reject(new Error("Late hung rejection"));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(rejections).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_2]);
  });

  it("keeps an in-flight claimNext unaborted during shutdown, skips prepare and run, and releases before resolving", async () => {
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const releaseGate = Promise.withResolvers<void>();
    const handlerRun = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const registered = registerJobHandler(createNoopJobHandler(handlerRun));
    const prepareSpy = vi.spyOn(registered, "prepare");
    let observedSignal: AbortSignal | undefined;
    let claimCalls = 0;

    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      handler: registered,
    });
    jobStore.claimNext = (params) => {
      claimCalls += 1;
      observedSignal = params?.signal;
      return new Promise((resolve, reject) => {
        params?.signal?.addEventListener(
          "abort",
          () => {
            reject(Object.assign(new Error("Aborted"), { code: "aborted" }));
          },
          { once: true },
        );
        void claimGate.promise.then(resolve, reject);
      });
    };
    const recordRelease = jobStore.release;
    jobStore.release = async (params) => {
      await recordRelease(params);
      await releaseGate.promise;
    };

    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    let isShutdownSettled = false;
    const shuttingDown = workLoop.shutdown().then(() => {
      isShutdownSettled = true;
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(observedSignal).toBeInstanceOf(AbortSignal);
    expect(observedSignal?.aborted).toBe(false);

    claimGate.resolve({
      kind: "claimed",
      claimedJob: { ...makeTestJob(JOB_ID_1), state: { completedSteps: 2 } },
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(prepareSpy).not.toHaveBeenCalled();
    expect(handlerRun).not.toHaveBeenCalled();
    expect(jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, claimId: CLAIM_ID, state: { completedSteps: 2 } },
    ]);
    expect(isShutdownSettled).toBe(false);

    releaseGate.resolve();
    await shuttingDown;
    expect(isShutdownSettled).toBe(true);
    expect(claimCalls).toBe(1);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects shutdown without releasing when an in-flight claimNext fails during shutdown", async () => {
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const { jobStore, logger, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };

    let shutdownError: unknown;
    const rejections = await _collectUnhandledRejections(async () => {
      workLoop.start();
      await vi.advanceTimersByTimeAsync(0);
      const shuttingDown = workLoop.shutdown().catch((error: unknown) => {
        shutdownError = error;
      });
      claimGate.reject(makeCodedTestError("57P01"));
      await shuttingDown;
    });

    expect(rejections).toEqual([]);
    expect(shutdownError).toMatchObject({ code: "57P01" });
    expect(jobStore.releasedJobs).toEqual([]);
    expectSafeErrorLog({ logger, code: "57P01" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects shutdown after claimTimeoutMs when a hung claimNext never settles during shutdown", async () => {
    const hungClaim = Promise.withResolvers<ClaimNextResult | undefined>();
    let observedSignal: AbortSignal | undefined;
    const { jobStore, logger, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    jobStore.claimNext = (params) => {
      observedSignal = params?.signal;
      return hungClaim.promise;
    };

    let shutdownError: unknown;
    const rejections = await _collectUnhandledRejections(async () => {
      workLoop.start();
      await vi.advanceTimersByTimeAsync(0);
      const shuttingDown = workLoop.shutdown().catch((error: unknown) => {
        shutdownError = error;
      });
      await vi.advanceTimersByTimeAsync(CLAIM_NEXT_TIMEOUT_MS - 1);
      expect(observedSignal?.aborted).toBe(false);
      expect(shutdownError).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      await shuttingDown;
      hungClaim.reject(makeCodedTestError("LATE_CLAIM"));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(observedSignal?.aborted).toBe(true);
    expect(rejections).toEqual([]);
    expect(shutdownError).toMatchObject({ code: "timeout" });
    expect(jobStore.releasedJobs).toEqual([]);
    expectSafeErrorLog({ logger, code: "timeout" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("dispatches no claimNext after shutdown starts following job release or wake", async () => {
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1), makeTestJob(JOB_ID_2)],
      handlerRun: makeAbortableRun(),
    });
    let claimCalls = 0;
    const defaultClaim = jobStore.claimNext;
    jobStore.claimNext = (params) => {
      claimCalls += 1;
      return defaultClaim(params);
    };

    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(claimCalls).toBe(1);

    await workLoop.shutdown();
    expect(workLoop.wake()).toBe(false);
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS * 2);

    expect(claimCalls).toBe(1);
    expect(jobStore.releasedJobs).toHaveLength(1);
    expect(jobStore.queue).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("suspends idle synchronously on accepted wakes, preserves empty poll idle, and rejects wakes on shutdown", async () => {
    const pendingClaim = Promise.withResolvers<ClaimNextResult | undefined>();
    const { jobStore, events, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toEqual(["idle"]);

    // Ordinary empty poll does not emit busy.
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(events).toEqual(["idle", "idle"]);

    // External wake emits busy synchronously before claimNext resolves.
    jobStore.claimNext = () => {
      return pendingClaim.promise;
    };
    const accepted = workLoop.wake();
    expect(accepted).toBe(true);
    expect(events).toEqual(["idle", "idle", "busy"]);

    pendingClaim.resolve(undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toEqual(["idle", "idle", "busy", "idle"]);

    // Wake after shutdown returns false and does not emit busy.
    await workLoop.shutdown();
    const afterShutdown = workLoop.wake();
    expect(afterShutdown).toBe(false);
    expect(events).toEqual(["idle", "idle", "busy", "idle"]);
  });

  it("propagates shutdown release failure as a rejection from shutdown without unhandled rejections", async () => {
    const { jobStore, logger, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1)],
      handlerRun: makeAbortableRun(),
    });
    jobStore.release = async () => {
      throw makeCodedTestError("57P01");
    };

    let shutdownError: unknown;
    const rejections = await _collectUnhandledRejections(async () => {
      workLoop.start();
      await vi.advanceTimersByTimeAsync(0);
      const shuttingDown = workLoop.shutdown().catch((error: unknown) => {
        shutdownError = error;
      });
      await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS * 3);
      await shuttingDown;
    });

    expect(rejections).toEqual([]);
    expect(shutdownError).toMatchObject({ code: "57P01" });
    expectSafeErrorLog({ logger, code: "57P01", jobId: JOB_ID_1 });
    expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
  });

  it("retries a transient unparseable claim finish and preserves claimErrorCode on persistent failure", async () => {
    const { jobStore, logger, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [
        makeUnparseableClaim("unsupported_job_type"),
        makeTestJob(JOB_ID_2),
      ],
    });
    let attemptsForJob1 = 0;
    const recordFinish = jobStore.finish;
    jobStore.finish = async (params) => {
      if (params.jobId === JOB_ID_1) {
        attemptsForJob1 += 1;
        if (attemptsForJob1 === 1) {
          throw makeCodedTestError("57P01");
        }
      }
      await recordFinish(params);
    };

    workLoop.start();
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS);
    expect(attemptsForJob1).toBe(2);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1, JOB_ID_2]);
    expect(JSON.stringify(logger.entries)).not.toContain(UNPARSEABLE_CLAIM_ID);

    const persistentHarness = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [
        makeUnparseableClaim("unsupported_job_type"),
        makeTestJob(JOB_ID_2),
      ],
    });
    const recordPersistentFinish = persistentHarness.jobStore.finish;
    persistentHarness.jobStore.finish = async (params) => {
      if (params.jobId === JOB_ID_1) {
        throw makeCodedTestError("57P01");
      }
      await recordPersistentFinish(params);
    };

    persistentHarness.workLoop.start();
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS * 3);
    expect(getFinishedJobIdsFromStore(persistentHarness.jobStore)).toEqual([
      JOB_ID_2,
    ]);
    expect(persistentHarness.logger.entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        details: expect.objectContaining({
          jobId: JOB_ID_1,
          claimErrorCode: "unsupported_job_type",
          errorCode: "57P01",
        }),
      }),
    );
    expect(JSON.stringify(persistentHarness.logger.entries)).not.toContain(
      UNPARSEABLE_CLAIM_ID,
    );
  });
});
