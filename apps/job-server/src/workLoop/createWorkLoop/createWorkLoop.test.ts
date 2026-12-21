import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { createWorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobHandler } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob } from "@job-server/jobStore/JobStore.types";
import type { FakeJobStore } from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

const IDLE_POLL_INTERVAL_MS = 30_000;
const JOB_ID_1 = "00000000-0000-4000-8000-000000000001";
const JOB_ID_2 = "00000000-0000-4000-8000-000000000002";
const JOB_ID_3 = "00000000-0000-4000-8000-000000000003";

function _claimedJobWithId(jobId: string): ClaimedJob {
  return createTestClaimedJob({ job: { id: jobId as BackgroundJob.Id } });
}

function _finishedJobIds(jobStore: Readonly<FakeJobStore>): BackgroundJob.Id[] {
  return jobStore.finishedJobs.map((finishedJob) => {
    return finishedJob.jobId;
  });
}

function _waitForAbort(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const onAbort = () => {
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function _createLoopHarness(
  options: Readonly<{
    claimedJobs?: readonly ClaimedJob[];
    handlerRun?: JobHandler<NoopPayload, NoopState>["run"];
    onIdle?: (workLoop: WorkLoop) => void;
  }> = {},
): {
  jobStore: FakeJobStore;
  logger: RecordingLogger;
  busyAndIdleEvents: string[];
  workLoop: WorkLoop;
} {
  const jobStore = createFakeJobStore(options.claimedJobs ?? []);
  const logger = createRecordingLogger();
  const busyAndIdleEvents: string[] = [];
  const workLoop = createWorkLoop({
    jobStore,
    handlerRegistry: createJobHandlerRegistry([
      registerJobHandler(createNoopJobHandler(options.handlerRun)),
    ]),
    logger,
    onBusy: () => {
      busyAndIdleEvents.push("busy");
    },
    onIdle: () => {
      busyAndIdleEvents.push("idle");
      options.onIdle?.(workLoop);
    },
    idlePollIntervalMs: IDLE_POLL_INTERVAL_MS,
  });
  return { jobStore, logger, busyAndIdleEvents, workLoop };
}

describe("createWorkLoop", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("claims and runs every queued job, then reports idle", async () => {
    const harness = _createLoopHarness({
      claimedJobs: [_claimedJobWithId(JOB_ID_1), _claimedJobWithId(JOB_ID_2)],
    });

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(_finishedJobIds(harness.jobStore)).toEqual([JOB_ID_1, JOB_ID_2]);
    expect(harness.busyAndIdleEvents).toEqual(["busy", "busy", "idle"]);
    await harness.workLoop.shutdown();
  });

  it("runs one job at a time however often it is woken", async () => {
    const { promise: firstJobCanFinish, resolve: finishFirstJob } =
      Promise.withResolvers<void>();
    const harness = _createLoopHarness({
      claimedJobs: [_claimedJobWithId(JOB_ID_1), _claimedJobWithId(JOB_ID_2)],
      handlerRun: async () => {
        await firstJobCanFinish;
        return { status: "succeeded", result: {} };
      },
    });

    harness.workLoop.start();
    harness.workLoop.wake();
    harness.workLoop.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(harness.jobStore.queue).toHaveLength(1);
    expect(harness.jobStore.finishedJobs).toEqual([]);

    finishFirstJob();
    await vi.advanceTimersByTimeAsync(0);
    expect(harness.jobStore.finishedJobs).toHaveLength(2);
    await harness.workLoop.shutdown();
  });

  it("drains again when a wake arrives during the last, empty claim", async () => {
    const harness = _createLoopHarness();
    const claimFromQueue = harness.jobStore.claimNext;
    let hasQueuedLateJob = false;
    harness.jobStore.claimNext = async () => {
      const claimedJob = await claimFromQueue();
      if (!claimedJob && !hasQueuedLateJob) {
        hasQueuedLateJob = true;
        harness.jobStore.queue.push(_claimedJobWithId(JOB_ID_3));
        harness.workLoop.wake();
      }
      return claimedJob;
    };

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(_finishedJobIds(harness.jobStore)).toEqual([JOB_ID_3]);
    expect(harness.busyAndIdleEvents).toEqual(["busy", "idle"]);
    await harness.workLoop.shutdown();
  });

  it("polls for work while idle", async () => {
    const harness = _createLoopHarness();

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(harness.busyAndIdleEvents).toEqual(["idle"]);

    harness.jobStore.queue.push(_claimedJobWithId(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);

    expect(harness.jobStore.finishedJobs).toHaveLength(1);
    await harness.workLoop.shutdown();
  });

  it("resets the idle poll timer when woken before the poll interval elapses", async () => {
    const harness = _createLoopHarness();

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);

    harness.jobStore.queue.push(_claimedJobWithId(JOB_ID_1));
    harness.workLoop.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(harness.jobStore.finishedJobs).toHaveLength(1);

    harness.jobStore.queue.push(_claimedJobWithId(JOB_ID_2));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    expect(harness.jobStore.finishedJobs).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    expect(harness.jobStore.finishedJobs).toHaveLength(2);
    await harness.workLoop.shutdown();
  });

  it("releases the running job and stops claiming on shutdown", async () => {
    const harness = _createLoopHarness({
      claimedJobs: [_claimedJobWithId(JOB_ID_1), _claimedJobWithId(JOB_ID_2)],
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        await _waitForAbort(context.shutdownSignal);
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    await harness.workLoop.shutdown();
    harness.workLoop.wake();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);

    expect(harness.jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, state: { completedSteps: 1 } },
    ]);
    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.queue).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the idle poll timer on shutdown while idle", async () => {
    const harness = _createLoopHarness();

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);

    await harness.workLoop.shutdown();
    expect(vi.getTimerCount()).toBe(0);

    harness.jobStore.queue.push(_claimedJobWithId(JOB_ID_1));
    harness.workLoop.wake();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS * 2);
    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.queue).toHaveLength(1);
  });

  it("awaits the active drain across concurrent and repeated shutdown calls", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const harness = _createLoopHarness({
      claimedJobs: [_claimedJobWithId(JOB_ID_1)],
      handlerRun: async (context) => {
        await _waitForAbort(context.shutdownSignal);
        await releaseGate.promise;
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);

    let isFirstResolved = false;
    let isSecondResolved = false;
    const firstShutdown = harness.workLoop.shutdown().then(() => {
      isFirstResolved = true;
    });
    const secondShutdown = harness.workLoop.shutdown().then(() => {
      isSecondResolved = true;
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(isFirstResolved).toBe(false);
    expect(isSecondResolved).toBe(false);

    releaseGate.resolve();
    await Promise.all([firstShutdown, secondShutdown]);
    await harness.workLoop.shutdown();

    expect(harness.jobStore.releasedJobs).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("releases a job claimed during shutdown without running its handler", async () => {
    const claimGate = Promise.withResolvers<ClaimedJob | undefined>();
    const handlerRun = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const harness = _createLoopHarness({
      claimedJobs: [_claimedJobWithId(JOB_ID_2)],
      handlerRun,
    });
    harness.jobStore.claimNext = async () => {
      return await claimGate.promise;
    };

    harness.workLoop.start();
    const shuttingDown = harness.workLoop.shutdown();
    claimGate.resolve(
      createTestClaimedJob({
        job: { id: JOB_ID_1 as BackgroundJob.Id },
        state: { completedSteps: 1 },
      }),
    );
    await shuttingDown;

    expect(handlerRun).not.toHaveBeenCalled();
    expect(harness.jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, state: { completedSteps: 1 } },
    ]);
    expect(harness.jobStore.queue).toHaveLength(1);
    expect(harness.busyAndIdleEvents).not.toContain("idle");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes idle and logs the error code without its message when a claim fails", async () => {
    const harness = _createLoopHarness();
    harness.jobStore.claimNext = async () => {
      throw Object.assign(
        new Error("connect ECONNREFUSED for 350 Fifth Avenue"),
        { code: "ECONNREFUSED" },
      );
    };

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(harness.busyAndIdleEvents).toEqual(["idle"]);
    expect(JSON.stringify(harness.logger.entries)).not.toContain(
      "Fifth Avenue",
    );
    expect(harness.logger.entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        details: expect.objectContaining({
          errorName: "Error",
          errorCode: "ECONNREFUSED",
        }),
      }),
    );
    await harness.workLoop.shutdown();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("logs the error without its message and keeps draining when recording a job outcome fails", async () => {
    const harness = _createLoopHarness({
      claimedJobs: [_claimedJobWithId(JOB_ID_1), _claimedJobWithId(JOB_ID_2)],
    });
    const recordFinish = harness.jobStore.finish;
    let hasFailedOnce = false;
    harness.jobStore.finish = async (params) => {
      if (!hasFailedOnce) {
        hasFailedOnce = true;
        throw Object.assign(new Error("Write failed for 350 Fifth Avenue"), {
          code: "57P01",
        });
      }
      await recordFinish(params);
    };

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(JSON.stringify(harness.logger.entries)).not.toContain(
      "Fifth Avenue",
    );
    expect(harness.logger.entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        details: expect.objectContaining({
          jobId: JOB_ID_1,
          errorName: "Error",
          errorCode: "57P01",
        }),
      }),
    );
    expect(_finishedJobIds(harness.jobStore)).toEqual([JOB_ID_2]);
    expect(harness.busyAndIdleEvents).toEqual(["busy", "busy", "idle"]);
    await harness.workLoop.shutdown();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not schedule a poll timer when onIdle triggers shutdown", async () => {
    const harness = _createLoopHarness({
      onIdle: (workLoop) => {
        void workLoop.shutdown();
      },
    });

    harness.workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);

    harness.jobStore.queue.push(_claimedJobWithId(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS * 2);
    expect(harness.jobStore.finishedJobs).toEqual([]);
  });
});
