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
  makeCodedTestError,
  makeTestJob,
  makeUnparseableClaim,
  UNPARSEABLE_CLAIM_ID,
  wrapThrowOnce,
} from "@job-server/workLoop/createWorkLoop/__tests__/createWorkLoop.fixtures";
import { FINISH_RETRY_BASE_DELAY_MS } from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ClaimNextResult,
  UnparseableClaimErrorCode,
} from "@job-server/jobStore/JobStore.types";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";

describe("createWorkLoop recovery", () => {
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

  it("goes idle, logs the error code without its message, and resumes polling after a claim fails", async () => {
    const { jobStore, logger, events, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    jobStore.claimNext = wrapThrowOnce({
      code: "ECONNREFUSED",
      originalCallback: jobStore.claimNext,
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toEqual(["idle"]);
    expectSafeErrorLog({ logger, code: "ECONNREFUSED" });
    jobStore.queue.push(makeTestJob(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1]);
  });

  it("logs the error without its message and keeps draining when recording a job outcome fails", async () => {
    const { jobStore, logger, events, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1), makeTestJob(JOB_ID_2)],
    });
    const recordFinish = jobStore.finish;
    jobStore.finish = async (params) => {
      if (params.jobId === JOB_ID_1) {
        throw makeCodedTestError("57P01");
      }
      await recordFinish(params);
    };
    workLoop.start();
    await vi.advanceTimersByTimeAsync(1_000);
    expectSafeErrorLog({ logger, code: "57P01", jobId: JOB_ID_1 });
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_2]);
    expect(events).toEqual(["busy", "busy", "idle"]);
  });

  it("logs the error without its message and still finishes the job when onBusy throws", async () => {
    const { jobStore, logger, events, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1)],
      onBusy: () => {
        throw makeCodedTestError("E_BUSY");
      },
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expectSafeErrorLog({ logger, code: "E_BUSY", jobId: JOB_ID_1 });
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1]);
    expect(events).toEqual(["busy", "idle"]);
  });

  it("logs the error without its message and keeps polling when onIdle throws", async () => {
    const { jobStore, logger, workLoop } = createWorkLoopHarness({
      activeLoops,
      onIdle: wrapThrowOnce({ code: "E_IDLE", originalCallback: () => {} }),
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expectSafeErrorLog({ logger, code: "E_IDLE" });
    expect(vi.getTimerCount()).toBe(1);
    jobStore.queue.push(makeTestJob(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1]);
  });

  it("does not schedule a poll timer when onIdle triggers shutdown", async () => {
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      onIdle: (loop) => {
        void loop.shutdown();
      },
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    jobStore.queue.push(makeTestJob(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS * 2);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("does not schedule a duplicate poll timer when onIdle triggers wake", async () => {
    let hasWokenOnce = false;
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      onIdle: (loop) => {
        if (!hasWokenOnce) {
          hasWokenOnce = true;
          jobStore.queue.push(makeTestJob(JOB_ID_1));
          loop.wake();
        }
      },
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1]);
    expect(vi.getTimerCount()).toBe(1);
    await workLoop.shutdown();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each<[UnparseableClaimErrorCode]>([
    ["unsupported_job_type"],
    ["invalid_payload"],
  ])(
    "fails an unparseable %s claim under its claimId and immediately runs the next job",
    async (errorCode) => {
      const { jobStore, logger, workLoop } = createWorkLoopHarness({
        activeLoops,
        claimedJobs: [makeUnparseableClaim(errorCode), makeTestJob(JOB_ID_2)],
      });
      workLoop.start();
      await vi.advanceTimersByTimeAsync(0);
      expect(jobStore.finishedJobs).toEqual([
        {
          jobId: JOB_ID_1,
          claimId: UNPARSEABLE_CLAIM_ID,
          outcome: { status: "failed", errorCode },
        },
        {
          jobId: JOB_ID_2,
          claimId: CLAIM_ID,
          outcome: { status: "succeeded", result: { completedSteps: 2 } },
        },
      ]);
      expect(logger.entries).toContainEqual(
        expect.objectContaining({
          level: "error",
          details: expect.objectContaining({ jobId: JOB_ID_1, errorCode }),
        }),
      );
      expect(JSON.stringify(logger.entries)).not.toContain(
        UNPARSEABLE_CLAIM_ID,
      );
      expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
    },
  );

  it("logs safely and keeps draining when finishing an unparseable claim fails", async () => {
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
    await vi.advanceTimersByTimeAsync(1_000);
    expectSafeErrorLog({ logger, code: "57P01", jobId: JOB_ID_1 });
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_2]);
    expect(JSON.stringify(logger.entries)).not.toContain(UNPARSEABLE_CLAIM_ID);
  });

  it("goes idle, logs timeout safely, and resumes polling when claimNext times out", async () => {
    const hungClaim = Promise.withResolvers<ClaimNextResult | undefined>();
    const { jobStore, logger, events, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimTimeoutMs: 500,
    });
    const defaultClaim = jobStore.claimNext;
    let hungFirstClaim = false;
    jobStore.claimNext = (signal) => {
      if (!hungFirstClaim) {
        hungFirstClaim = true;
        return hungClaim.promise;
      }
      return defaultClaim(signal);
    };

    workLoop.start();
    await vi.advanceTimersByTimeAsync(500);
    expect(events).toEqual(["idle"]);
    expectSafeErrorLog({ logger, code: "timeout" });

    jobStore.queue.push(makeTestJob(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1]);
  });

  it("finishes an unparseable claim during shutdown without invoking handlers and rejects shutdown on finish failure", async () => {
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const handlerRun = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const registered = registerJobHandler(createNoopJobHandler(handlerRun));
    const prepareSpy = vi.spyOn(registered, "prepare");
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      handler: registered,
    });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };

    workLoop.start();
    const shuttingDown = workLoop.shutdown();
    claimGate.resolve(makeUnparseableClaim("invalid_payload"));
    await shuttingDown;
    expect(prepareSpy).not.toHaveBeenCalled();
    expect(handlerRun).not.toHaveBeenCalled();
    expect(jobStore.finishedJobs).toEqual([
      {
        jobId: JOB_ID_1,
        claimId: UNPARSEABLE_CLAIM_ID,
        outcome: { status: "failed", errorCode: "invalid_payload" },
      },
    ]);

    const failingGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const failingHarness = createWorkLoopHarness({ activeLoops });
    failingHarness.jobStore.claimNext = () => {
      return failingGate.promise;
    };
    failingHarness.jobStore.finish = async () => {
      throw makeCodedTestError("57P01");
    };
    failingHarness.workLoop.start();
    let shutdownError: unknown;
    const failingShutdown = failingHarness.workLoop
      .shutdown()
      .catch((error: unknown) => {
        shutdownError = error;
      });
    failingGate.resolve(makeUnparseableClaim("unsupported_job_type"));
    await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS * 3);
    await failingShutdown;
    expect(shutdownError).toMatchObject({ code: "57P01" });
    expect(JSON.stringify(failingHarness.logger.entries)).not.toContain(
      UNPARSEABLE_CLAIM_ID,
    );
  });
});
