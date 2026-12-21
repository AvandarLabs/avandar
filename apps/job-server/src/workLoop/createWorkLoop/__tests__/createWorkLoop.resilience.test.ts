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

  it("aborts a hung claimNext cleanly when shutdown begins", async () => {
    let observedSignal: AbortSignal | undefined;
    const { jobStore, logger, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    jobStore.claimNext = (params) => {
      observedSignal = params?.signal;
      return new Promise((_resolve, reject) => {
        params?.signal?.addEventListener(
          "abort",
          () => {
            reject(Object.assign(new Error("Aborted"), { code: "aborted" }));
          },
          { once: true },
        );
      });
    };

    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(observedSignal).toBeInstanceOf(AbortSignal);
    expect(observedSignal?.aborted).toBe(false);

    await workLoop.shutdown();
    expect(observedSignal?.aborted).toBe(true);
    expect(logger.entries).not.toContainEqual(
      expect.objectContaining({ level: "error" }),
    );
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
