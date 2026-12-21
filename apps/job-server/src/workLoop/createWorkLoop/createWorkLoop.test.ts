import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { createWorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobHandler } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob } from "@job-server/jobStore/JobStore.types";
import type { FakeJobStore } from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";

const IDLE_POLL_INTERVAL_MS = 30_000;
const JOB_ID_1 = "00000000-0000-4000-8000-000000000001";
const JOB_ID_2 = "00000000-0000-4000-8000-000000000002";
const JOB_ID_3 = "00000000-0000-4000-8000-000000000003";

function _job(jobId: string): ClaimedJob {
  return createTestClaimedJob({ job: { id: jobId as BackgroundJob.Id } });
}

function _finishedIds(jobStore: Readonly<FakeJobStore>): BackgroundJob.Id[] {
  return jobStore.finishedJobs.map((finishedJob) => {
    return finishedJob.jobId;
  });
}

function _codedError(code: string): Error {
  return Object.assign(new Error(`Failed for 350 Fifth Avenue (${code})`), {
    code,
  });
}

function _throwOnce<TArgs extends readonly unknown[], TResult>(
  options: Readonly<{ code: string; next: (...args: TArgs) => TResult }>,
): (...args: TArgs) => TResult {
  let hasThrown = false;
  return (...args) => {
    if (!hasThrown) {
      hasThrown = true;
      throw _codedError(options.code);
    }
    return options.next(...args);
  };
}

function _expectErrorLog(
  options: Readonly<{ logger: RecordingLogger; code: string; jobId?: string }>,
): void {
  expect(JSON.stringify(options.logger.entries)).not.toContain("Fifth Avenue");
  expect(options.logger.entries).toContainEqual(
    expect.objectContaining({
      level: "error",
      details: expect.objectContaining({
        errorName: "Error",
        errorCode: options.code,
        ...(options.jobId === undefined ? {} : { jobId: options.jobId }),
      }),
    }),
  );
}

function _abortableRun(
  afterAbort?: Promise<void>,
): JobHandler<NoopPayload, NoopState>["run"] {
  return async (context) => {
    await context.saveState({ completedSteps: 1 });
    await new Promise<void>((resolve) => {
      context.shutdownSignal.addEventListener(
        "abort",
        () => {
          resolve();
        },
        { once: true },
      );
    });
    await afterAbort;
    context.shutdownSignal.throwIfAborted();
    return { status: "succeeded", result: {} };
  };
}

describe("createWorkLoop", () => {
  const activeLoops: WorkLoop[] = [];

  const createHarness = (
    options: Readonly<{
      claimedJobs?: readonly ClaimedJob[];
      handlerRun?: JobHandler<NoopPayload, NoopState>["run"];
      onBusy?: () => void;
      onIdle?: (workLoop: WorkLoop) => void;
    }> = {},
  ) => {
    const jobStore = createFakeJobStore(options.claimedJobs ?? []);
    const logger = createRecordingLogger();
    const events: string[] = [];
    const workLoop = createWorkLoop({
      jobStore,
      handlerRegistry: createJobHandlerRegistry([
        registerJobHandler(createNoopJobHandler(options.handlerRun)),
      ]),
      logger,
      onBusy: () => {
        events.push("busy");
        options.onBusy?.();
      },
      onIdle: () => {
        events.push("idle");
        options.onIdle?.(workLoop);
      },
      idlePollIntervalMs: IDLE_POLL_INTERVAL_MS,
    });
    activeLoops.push(workLoop);
    return { jobStore, logger, events, workLoop };
  };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(async () => {
    await Promise.all(
      activeLoops.splice(0).map((loop) => {
        return loop.shutdown();
      }),
    );
    vi.useRealTimers();
  });

  it("claims and runs every queued job, then reports idle", async () => {
    const { jobStore, events, workLoop } = createHarness({
      claimedJobs: [_job(JOB_ID_1), _job(JOB_ID_2)],
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(_finishedIds(jobStore)).toEqual([JOB_ID_1, JOB_ID_2]);
    expect(events).toEqual(["busy", "busy", "idle"]);
  });

  it("runs one job at a time however often it is woken", async () => {
    const firstJobGate = Promise.withResolvers<void>();
    const { jobStore, workLoop } = createHarness({
      claimedJobs: [_job(JOB_ID_1), _job(JOB_ID_2)],
      handlerRun: async () => {
        await firstJobGate.promise;
        return { status: "succeeded", result: {} };
      },
    });
    workLoop.start();
    workLoop.wake();
    workLoop.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.queue).toHaveLength(1);
    expect(jobStore.finishedJobs).toEqual([]);
    firstJobGate.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.finishedJobs).toHaveLength(2);
  });

  it("drains again when a wake arrives during the last, empty claim", async () => {
    const { jobStore, events, workLoop } = createHarness();
    const claimFromQueue = jobStore.claimNext;
    let hasQueuedLateJob = false;
    jobStore.claimNext = async () => {
      const claimedJob = await claimFromQueue();
      if (!claimedJob && !hasQueuedLateJob) {
        hasQueuedLateJob = true;
        jobStore.queue.push(_job(JOB_ID_3));
        workLoop.wake();
      }
      return claimedJob;
    };
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(_finishedIds(jobStore)).toEqual([JOB_ID_3]);
    expect(events).toEqual(["busy", "idle"]);
  });

  it("polls for work while idle", async () => {
    const { jobStore, events, workLoop } = createHarness();
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toEqual(["idle"]);
    jobStore.queue.push(_job(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(jobStore.finishedJobs).toHaveLength(1);
  });

  it("resets the idle poll timer when woken before the poll interval elapses", async () => {
    const { jobStore, workLoop } = createHarness();
    workLoop.start();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    jobStore.queue.push(_job(JOB_ID_1));
    workLoop.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.finishedJobs).toHaveLength(1);
    jobStore.queue.push(_job(JOB_ID_2));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    expect(jobStore.finishedJobs).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    expect(jobStore.finishedJobs).toHaveLength(2);
  });

  it("releases the running job and stops claiming on shutdown", async () => {
    const { jobStore, workLoop } = createHarness({
      claimedJobs: [_job(JOB_ID_1), _job(JOB_ID_2)],
      handlerRun: _abortableRun(),
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    await workLoop.shutdown();
    workLoop.wake();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, state: { completedSteps: 1 } },
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.queue).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the idle poll timer on shutdown while idle", async () => {
    const { jobStore, workLoop } = createHarness();
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    await workLoop.shutdown();
    expect(vi.getTimerCount()).toBe(0);
    jobStore.queue.push(_job(JOB_ID_1));
    workLoop.wake();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS * 2);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.queue).toHaveLength(1);
  });

  it("awaits the active drain across concurrent and repeated shutdown calls", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const { jobStore, workLoop } = createHarness({
      claimedJobs: [_job(JOB_ID_1)],
      handlerRun: _abortableRun(releaseGate.promise),
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    const resolved: string[] = [];
    const track = (label: string) => {
      return workLoop.shutdown().then(() => {
        resolved.push(label);
      });
    };
    const pending = Promise.all([track("first"), track("second")]);
    await vi.advanceTimersByTimeAsync(0);
    expect(resolved).toEqual([]);
    releaseGate.resolve();
    await pending;
    await workLoop.shutdown();
    expect(resolved).toHaveLength(2);
    expect(jobStore.releasedJobs).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("releases a job claimed during shutdown without running its handler", async () => {
    const claimGate = Promise.withResolvers<ClaimedJob | undefined>();
    const handlerRun = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const { jobStore, events, workLoop } = createHarness({
      claimedJobs: [_job(JOB_ID_2)],
      handlerRun,
    });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };
    workLoop.start();
    const shuttingDown = workLoop.shutdown();
    claimGate.resolve({ ..._job(JOB_ID_1), state: { completedSteps: 1 } });
    await shuttingDown;
    expect(handlerRun).not.toHaveBeenCalled();
    expect(jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, state: { completedSteps: 1 } },
    ]);
    expect(jobStore.queue).toHaveLength(1);
    expect(events).not.toContain("idle");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("awaits drain completion when shutdown is called synchronously inside claimNext", async () => {
    const claimGate = Promise.withResolvers<ClaimedJob | undefined>();
    let shuttingDown: Promise<void> | undefined;
    let isShutdownResolved = false;
    const { jobStore, workLoop } = createHarness();
    jobStore.claimNext = () => {
      shuttingDown = workLoop.shutdown().then(() => {
        isShutdownResolved = true;
      });
      return claimGate.promise;
    };
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(isShutdownResolved).toBe(false);
    claimGate.resolve(_job(JOB_ID_1));
    await shuttingDown;
    expect(isShutdownResolved).toBe(true);
    expect(jobStore.releasedJobs).toEqual([{ jobId: JOB_ID_1, state: {} }]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("goes idle, logs the error code without its message, and resumes polling after a claim fails", async () => {
    const { jobStore, logger, events, workLoop } = createHarness();
    jobStore.claimNext = _throwOnce({
      code: "ECONNREFUSED",
      next: jobStore.claimNext,
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toEqual(["idle"]);
    _expectErrorLog({ logger, code: "ECONNREFUSED" });
    jobStore.queue.push(_job(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(_finishedIds(jobStore)).toEqual([JOB_ID_1]);
  });

  it("logs the error without its message and keeps draining when recording a job outcome fails", async () => {
    const { jobStore, logger, events, workLoop } = createHarness({
      claimedJobs: [_job(JOB_ID_1), _job(JOB_ID_2)],
    });
    jobStore.finish = _throwOnce({ code: "57P01", next: jobStore.finish });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    _expectErrorLog({ logger, code: "57P01", jobId: JOB_ID_1 });
    expect(_finishedIds(jobStore)).toEqual([JOB_ID_2]);
    expect(events).toEqual(["busy", "busy", "idle"]);
  });

  it("logs the error without its message and still finishes the job when onBusy throws", async () => {
    const { jobStore, logger, events, workLoop } = createHarness({
      claimedJobs: [_job(JOB_ID_1)],
      onBusy: () => {
        throw _codedError("E_BUSY");
      },
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    _expectErrorLog({ logger, code: "E_BUSY", jobId: JOB_ID_1 });
    expect(_finishedIds(jobStore)).toEqual([JOB_ID_1]);
    expect(events).toEqual(["busy", "idle"]);
  });

  it("logs the error without its message and keeps polling when onIdle throws", async () => {
    const { jobStore, logger, workLoop } = createHarness({
      onIdle: _throwOnce({ code: "E_IDLE", next: () => {} }),
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    _expectErrorLog({ logger, code: "E_IDLE" });
    expect(vi.getTimerCount()).toBe(1);
    jobStore.queue.push(_job(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(_finishedIds(jobStore)).toEqual([JOB_ID_1]);
  });

  it("does not schedule a poll timer when onIdle triggers shutdown", async () => {
    const { jobStore, workLoop } = createHarness({
      onIdle: (loop) => {
        void loop.shutdown();
      },
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    jobStore.queue.push(_job(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS * 2);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("does not schedule a duplicate poll timer when onIdle triggers wake", async () => {
    let hasWokenOnce = false;
    const { jobStore, workLoop } = createHarness({
      onIdle: (loop) => {
        if (!hasWokenOnce) {
          hasWokenOnce = true;
          jobStore.queue.push(_job(JOB_ID_1));
          loop.wake();
        }
      },
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(_finishedIds(jobStore)).toEqual([JOB_ID_1]);
    expect(vi.getTimerCount()).toBe(1);
    await workLoop.shutdown();
    expect(vi.getTimerCount()).toBe(0);
  });
});
