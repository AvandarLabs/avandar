import {
  CLAIM_ID,
  collectUnhandledRejections,
  createShutdownClaimHarness,
  createWorkLoopHarness,
  expectSafeErrorLog,
  expectShutdownReleasedClaimWithoutRunning,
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

    const rejections = await collectUnhandledRejections(async () => {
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
    const {
      claimGate,
      releaseGate,
      handlerRun,
      prepareSpy,
      claimObservation,
      jobStore,
      workLoop,
    } = createShutdownClaimHarness(activeLoops);

    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    let isShutdownSettled = false;
    const shuttingDown = workLoop.shutdown().then(() => {
      isShutdownSettled = true;
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(claimObservation.signal).toBeInstanceOf(AbortSignal);
    expect(claimObservation.signal?.aborted).toBe(false);

    claimGate.resolve({
      kind: "claimed",
      claimedJob: { ...makeTestJob(JOB_ID_1), state: { completedSteps: 2 } },
    });
    await vi.advanceTimersByTimeAsync(0);

    expectShutdownReleasedClaimWithoutRunning({
      prepareSpy,
      handlerRun,
      jobStore,
      isShutdownSettled,
    });

    releaseGate.resolve();
    await shuttingDown;
    expect(isShutdownSettled).toBe(true);
    expect(claimObservation.calls).toBe(1);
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
    const rejections = await collectUnhandledRejections(async () => {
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
    jobStore.claimNext = (signal) => {
      observedSignal = signal;
      return hungClaim.promise;
    };

    let shutdownError: unknown;
    const rejections = await collectUnhandledRejections(async () => {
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
    jobStore.claimNext = (signal) => {
      claimCalls += 1;
      return defaultClaim(signal);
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
    const rejections = await collectUnhandledRejections(async () => {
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

  it("retries a transient unparseable claim finish and then finishes the next job", async () => {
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
  });

  it("preserves claimErrorCode when an unparseable claim finish keeps failing", async () => {
    const { jobStore, logger, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [
        makeUnparseableClaim("unsupported_job_type"),
        makeTestJob(JOB_ID_2),
      ],
    });
    const recordFinish = jobStore.finish;
    jobStore.finish = async (params) => {
      if (params.jobId === JOB_ID_1) {
        throw makeCodedTestError("57P01");
      }
      await recordFinish(params);
    };

    workLoop.start();
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS * 3);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_2]);
    expect(logger.entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        details: expect.objectContaining({
          jobId: JOB_ID_1,
          claimErrorCode: "unsupported_job_type",
          errorCode: "57P01",
        }),
      }),
    );
    expect(JSON.stringify(logger.entries)).not.toContain(UNPARSEABLE_CLAIM_ID);
  });
});
