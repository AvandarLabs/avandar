import {
  CLAIM_ID,
  createWorkLoopHarness,
  getFinishedJobIdsFromStore,
  IDLE_POLL_INTERVAL_MS,
  JOB_ID_1,
  JOB_ID_2,
  JOB_ID_3,
  makeAbortableRun,
  makeTestJob,
} from "@job-server/workLoop/createWorkLoop/__tests__/createWorkLoop.fixtures";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ClaimNextResult } from "@job-server/jobStore/JobStore.types";
import type { WorkLoop } from "@job-server/workLoop/createWorkLoop/createWorkLoop";

describe("createWorkLoop lifecycle", () => {
  const activeLoops: WorkLoop[] = [];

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
    const { jobStore, events, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1), makeTestJob(JOB_ID_2)],
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1, JOB_ID_2]);
    expect(events).toEqual(["busy", "busy", "idle"]);
  });

  it("runs one job at a time however often it is woken", async () => {
    const firstJobGate = Promise.withResolvers<void>();
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1), makeTestJob(JOB_ID_2)],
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
    const { jobStore, events, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    const claimFromQueue = jobStore.claimNext;
    let hasQueuedLateJob = false;
    jobStore.claimNext = async () => {
      const claimResult = await claimFromQueue();
      if (!claimResult && !hasQueuedLateJob) {
        hasQueuedLateJob = true;
        jobStore.queue.push(makeTestJob(JOB_ID_3));
        workLoop.wake();
      }
      return claimResult;
    };
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_3]);
    expect(events).toEqual(["busy", "busy", "idle"]);
  });

  it("polls for work while idle", async () => {
    const { jobStore, events, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toEqual(["idle"]);
    jobStore.queue.push(makeTestJob(JOB_ID_1));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(jobStore.finishedJobs).toHaveLength(1);
  });

  it("resets the idle poll timer when woken before the poll interval elapses", async () => {
    const { jobStore, workLoop } = createWorkLoopHarness({ activeLoops });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    jobStore.queue.push(makeTestJob(JOB_ID_1));
    workLoop.wake();
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.finishedJobs).toHaveLength(1);
    jobStore.queue.push(makeTestJob(JOB_ID_2));
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    expect(jobStore.finishedJobs).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS / 2);
    expect(jobStore.finishedJobs).toHaveLength(2);
  });

  it("releases the running job and stops claiming on shutdown", async () => {
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1), makeTestJob(JOB_ID_2)],
      handlerRun: makeAbortableRun(),
    });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    await workLoop.shutdown();
    workLoop.wake();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    expect(jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, claimId: CLAIM_ID, state: { completedSteps: 1 } },
    ]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.queue).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears the idle poll timer on shutdown while idle", async () => {
    const { jobStore, workLoop } = createWorkLoopHarness({ activeLoops });
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(1);
    await workLoop.shutdown();
    expect(vi.getTimerCount()).toBe(0);
    jobStore.queue.push(makeTestJob(JOB_ID_1));
    workLoop.wake();
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS * 2);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.queue).toHaveLength(1);
  });

  it("awaits the active drain across concurrent and repeated shutdown calls", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_1)],
      handlerRun: makeAbortableRun(releaseGate.promise),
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
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const handlerRun = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const { jobStore, events, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [makeTestJob(JOB_ID_2)],
      handlerRun,
    });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };
    workLoop.start();
    const shuttingDown = workLoop.shutdown();
    claimGate.resolve({
      kind: "claimed",
      claimedJob: { ...makeTestJob(JOB_ID_1), state: { completedSteps: 1 } },
    });
    await shuttingDown;
    expect(handlerRun).not.toHaveBeenCalled();
    expect(jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, claimId: CLAIM_ID, state: { completedSteps: 1 } },
    ]);
    expect(jobStore.queue).toHaveLength(1);
    expect(events).not.toContain("idle");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("awaits drain completion when shutdown is called synchronously inside claimNext", async () => {
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    let shuttingDown: Promise<void> | undefined;
    let isShutdownResolved = false;
    const { jobStore, workLoop } = createWorkLoopHarness({ activeLoops });
    jobStore.claimNext = () => {
      shuttingDown = workLoop.shutdown().then(() => {
        isShutdownResolved = true;
      });
      return claimGate.promise;
    };
    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(isShutdownResolved).toBe(false);
    claimGate.resolve({ kind: "claimed", claimedJob: makeTestJob(JOB_ID_1) });
    await shuttingDown;
    expect(isShutdownResolved).toBe(true);
    expect(jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_1, claimId: CLAIM_ID, state: {} },
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("drains a 500-job stream serially in FIFO order and reports idle once", async () => {
    const jobIds = Array.from({ length: 500 }, (_unused, index) => {
      const suffix = String(index + 1).padStart(12, "0");
      return uuid<"BackgroundJob">(`00000000-0000-4000-8000-${suffix}`);
    });
    const startedIds: BackgroundJob.Id[] = [];
    let activeCount = 0;
    let maxActiveCount = 0;

    const { jobStore, events, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: jobIds.map((jobId) => {
        return makeTestJob(jobId);
      }),
      handlerRun: async (context) => {
        activeCount += 1;
        maxActiveCount = Math.max(maxActiveCount, activeCount);
        startedIds.push(context.job.id);
        await Promise.resolve();
        activeCount -= 1;
        return { status: "succeeded", result: {} };
      },
    });

    workLoop.start();
    await vi.advanceTimersByTimeAsync(0);

    expect(maxActiveCount).toBe(1);
    expect(startedIds).toEqual(jobIds);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual(jobIds);
    expect(
      events.filter((event) => {
        return event === "idle";
      }),
    ).toEqual(["idle"]);
    expect(events.at(-1)).toBe("idle");
  });

  it("stops draining mid-stream on shutdown, releases the active job, leaves queued jobs untouched, and clears timers", async () => {
    const secondJobStarted = Promise.withResolvers<void>();
    const abortableRun = makeAbortableRun();
    let claimCalls = 0;

    const { jobStore, workLoop } = createWorkLoopHarness({
      activeLoops,
      claimedJobs: [
        makeTestJob(JOB_ID_1),
        makeTestJob(JOB_ID_2),
        makeTestJob(JOB_ID_3),
      ],
      handlerRun: async (context) => {
        if (context.job.id === JOB_ID_1) {
          return { status: "succeeded", result: {} };
        }
        secondJobStarted.resolve();
        return await abortableRun(context);
      },
    });
    const defaultClaim = jobStore.claimNext;
    jobStore.claimNext = (signal) => {
      claimCalls += 1;
      return defaultClaim(signal);
    };

    workLoop.start();
    await secondJobStarted.promise;
    await vi.advanceTimersByTimeAsync(0);
    await workLoop.shutdown();

    expect(claimCalls).toBe(2);
    expect(getFinishedJobIdsFromStore(jobStore)).toEqual([JOB_ID_1]);
    expect(jobStore.releasedJobs).toEqual([
      { jobId: JOB_ID_2, claimId: CLAIM_ID, state: { completedSteps: 1 } },
    ]);
    expect(jobStore.queue).toEqual([makeTestJob(JOB_ID_3)]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves shutdown cleanly when an in-flight claimNext returns empty during shutdown", async () => {
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const { jobStore, events, workLoop } = createWorkLoopHarness({
      activeLoops,
    });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };

    workLoop.start();
    const shuttingDown = workLoop.shutdown();
    claimGate.resolve(undefined);
    await shuttingDown;

    expect(jobStore.releasedJobs).toEqual([]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(events).not.toContain("idle");
    expect(vi.getTimerCount()).toBe(0);
  });
});
