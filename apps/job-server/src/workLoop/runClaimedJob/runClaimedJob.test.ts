import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { runClaimedJob } from "@job-server/workLoop/runClaimedJob/runClaimedJob";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  JobHandler,
  JobHandlerOutcome,
} from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob } from "@job-server/jobStore/JobStore.types";
import type { FakeJobStore } from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";

const HEARTBEAT_INTERVAL_MS = 15_000;
const CLAIM_ID = "55555555-5555-4555-8555-555555555555";

function _createHarness(
  options: Readonly<{
    claimedJob?: ClaimedJob;
    handlerRun?: JobHandler<NoopPayload, NoopState>["run"];
    hasHandler?: boolean;
  }> = {},
): {
  jobStore: FakeJobStore;
  logger: RecordingLogger;
  shutdownController: AbortController;
  run: () => Promise<void>;
} {
  const jobStore = createFakeJobStore();
  const logger = createRecordingLogger();
  const shutdownController = new AbortController();
  const handlers =
    options.hasHandler === false
      ? []
      : [registerJobHandler(createNoopJobHandler(options.handlerRun))];
  const run = async () => {
    await runClaimedJob({
      claimedJob: options.claimedJob ?? createTestClaimedJob(),
      handlerRegistry: createJobHandlerRegistry(handlers),
      jobStore,
      logger,
      shutdownSignal: shutdownController.signal,
      heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
    });
  };
  return { jobStore, logger, shutdownController, run };
}

function _waitForAbort(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const onAbort = () => {
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function _runAndAbort(
  options: Readonly<{
    run: () => Promise<void>;
    shutdownController: AbortController;
    delayMs?: number;
  }>,
): Promise<void> {
  const running = options.run();
  await vi.advanceTimersByTimeAsync(options.delayMs ?? 0);
  options.shutdownController.abort();
  await running;
}

function _waitForGate(
  gate: Promise<void>,
): JobHandler<NoopPayload, NoopState>["run"] {
  return async () => {
    await gate;
    return { status: "succeeded", result: {} };
  };
}

async function _throwLookupError(): Promise<JobHandlerOutcome> {
  throw new Error("Lookup failed for 350 Fifth Avenue");
}

function _finished(outcome: JobHandlerOutcome): Record<string, unknown> {
  return { jobId: expect.any(String), claimId: CLAIM_ID, outcome };
}

function _released(state: unknown = {}): Record<string, unknown> {
  return { jobId: expect.any(String), claimId: CLAIM_ID, state };
}

function _errorLogEntry(level: "error" | "warn"): unknown {
  return expect.objectContaining({
    level,
    details: expect.objectContaining({ errorName: "Error" }),
  });
}

function _trackSerializedHeartbeats(
  options: Readonly<{
    jobStore: FakeJobStore;
    blockCallIndex: number;
    gate: Promise<void>;
  }>,
): { maxActive: number; writes: string[] } {
  let active = 0;
  let calls = 0;
  const probe = { maxActive: 0, writes: [] as string[] };
  options.jobStore.heartbeat = async (params) => {
    calls += 1;
    active += 1;
    probe.maxActive = Math.max(probe.maxActive, active);
    try {
      await (calls === options.blockCallIndex
        ? options.gate
        : Promise.resolve());
      probe.writes.push(`${params.progressCurrent}/${params.progressTotal}`);
      return true;
    } finally {
      active -= 1;
    }
  };
  return probe;
}

describe("runClaimedJob", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the handler and finishes the job with its outcome", async () => {
    const noopRun = createNoopJobHandler().run;
    const contextKeys: string[][] = [];
    const { jobStore, logger, run } = _createHarness({
      handlerRun: async (context) => {
        contextKeys.push(Object.keys(context));
        return await noopRun(context);
      },
    });
    await run();
    expect(contextKeys[0]).not.toContain("claimId");
    expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
    expect(jobStore.heartbeats).toEqual([
      {
        jobId: expect.any(String),
        claimId: CLAIM_ID,
        progressCurrent: 2,
        progressTotal: 2,
      },
    ]);
    expect(jobStore.savedStates).toEqual([_released({ completedSteps: 2 })]);
    expect(jobStore.finishedJobs).toEqual([
      _finished({ status: "succeeded", result: { completedSteps: 2 } }),
    ]);
  });

  it("writes a heartbeat every 15 seconds while the handler runs", async () => {
    const gate = Promise.withResolvers<void>();
    const { jobStore, run } = _createHarness({
      handlerRun: _waitForGate(gate.promise),
    });
    const running = run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    expect(jobStore.heartbeats).toHaveLength(2);
    gate.resolve();
    await running;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    expect(jobStore.heartbeats).toHaveLength(2);
  });

  it("treats a false heartbeat as cancelled and stops periodic heartbeats", async () => {
    const gate = Promise.withResolvers<void>();
    const { jobStore, run } = _createHarness({
      handlerRun: _waitForGate(gate.promise),
    });
    jobStore.isJobStillRunning = false;
    const running = run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);
    gate.resolve();
    await running;
    expect(jobStore.heartbeats).toHaveLength(1);
    expect(jobStore.finishedJobs).toEqual([_finished({ status: "cancelled" })]);
  });

  it("tells the handler a reported progress hit a cancelled job", async () => {
    const { jobStore, run } = _createHarness();
    jobStore.isJobStillRunning = false;
    await run();
    expect(jobStore.savedStates).toEqual([]);
    expect(jobStore.finishedJobs).toEqual([_finished({ status: "cancelled" })]);
  });

  it("releases the job with a snapshot of its latest saved state on shutdown", async () => {
    const harness = _createHarness({
      handlerRun: async (context) => {
        const state = { completedSteps: 1 };
        await context.saveState(state);
        state.completedSteps = 99;
        await _waitForAbort(context.shutdownSignal);
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });
    await _runAndAbort(harness);
    const { jobStore, logger } = harness;
    expect(jobStore.releasedJobs).toEqual([_released({ completedSteps: 1 })]);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(JSON.stringify(logger.entries)).not.toContain(CLAIM_ID);
  });

  it("fails a job whose type has no handler", async () => {
    const { jobStore, run } = _createHarness({ hasHandler: false });
    await run();
    expect(jobStore.finishedJobs).toEqual([
      _finished({ status: "failed", errorCode: "unsupported_job_type" }),
    ]);
  });

  it("fails a job whose stored payload does not parse", async () => {
    const { jobStore, run } = _createHarness({
      claimedJob: createTestClaimedJob({ payload: null }),
    });
    await run();
    expect(jobStore.finishedJobs).toEqual([
      _finished({ status: "failed", errorCode: "invalid_payload" }),
    ]);
  });

  it("gives up when the handler throws on the last attempt", async () => {
    const { jobStore, run } = _createHarness({
      claimedJob: createTestClaimedJob({ job: { attemptCount: 3 } }),
      handlerRun: _throwLookupError,
    });
    await run();
    expect(jobStore.finishedJobs).toEqual([
      _finished({ status: "failed", errorCode: "gave_up" }),
    ]);
  });

  it("leaves the job running without further heartbeats when the handler throws earlier", async () => {
    const { jobStore, run } = _createHarness({ handlerRun: _throwLookupError });
    await run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 3);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([]);
    expect(jobStore.heartbeats).toEqual([]);
  });

  it("never logs an error's message", async () => {
    const { logger, run } = _createHarness({ handlerRun: _throwLookupError });
    await run();
    expect(JSON.stringify(logger.entries)).not.toContain("Fifth Avenue");
    expect(logger.entries).toContainEqual(_errorLogEntry("error"));
  });

  it("serializes periodic heartbeats and waits before reporting newer progress", async () => {
    const gate = Promise.withResolvers<void>();
    const { jobStore, run } = _createHarness({
      handlerRun: async (context) => {
        await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
        const progressReport = context.reportProgress({ current: 2, total: 2 });
        gate.resolve();
        await progressReport;
        return { status: "succeeded", result: {} };
      },
    });
    const probe = _trackSerializedHeartbeats({
      jobStore,
      blockCallIndex: 1,
      gate: gate.promise,
    });
    await run();
    expect(probe.maxActive).toBe(1);
    expect(probe.writes).toEqual(["0/0", "2/2"]);
  });

  it("serializes concurrent reportProgress calls while idle and behind a heartbeat", async () => {
    const gate = Promise.withResolvers<void>();
    const { jobStore, run } = _createHarness({
      handlerRun: async (context) => {
        await Promise.all([
          context.reportProgress({ current: 1, total: 4 }),
          context.reportProgress({ current: 2, total: 4 }),
        ]);
        await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
        const behindPeriodic = Promise.all([
          context.reportProgress({ current: 3, total: 4 }),
          context.reportProgress({ current: 4, total: 4 }),
        ]);
        gate.resolve();
        await behindPeriodic;
        return { status: "succeeded", result: {} };
      },
    });
    const probe = _trackSerializedHeartbeats({
      jobStore,
      blockCallIndex: 3,
      gate: gate.promise,
    });
    await run();
    expect(probe.maxActive).toBe(1);
    expect(probe.writes).toEqual(["1/4", "2/4", "2/4", "4/4", "4/4"]);
  });

  it("observes cancellation from an in-flight heartbeat before settling", async () => {
    const inFlightHeartbeat = Promise.withResolvers<boolean>();
    const handlerCanFinish = Promise.withResolvers<void>();
    const { jobStore, run } = _createHarness({
      handlerRun: _waitForGate(handlerCanFinish.promise),
    });
    jobStore.heartbeat = async () => {
      return await inFlightHeartbeat.promise;
    };
    const running = run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
    handlerCanFinish.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.finishedJobs).toEqual([]);
    inFlightHeartbeat.resolve(false);
    await running;
    expect(jobStore.finishedJobs).toEqual([_finished({ status: "cancelled" })]);
  });

  it("releases immediately without running the handler when shutdown is already aborted", async () => {
    const handlerRun = vi.fn(async () => {
      return { status: "succeeded" as const, result: {} };
    });
    const { jobStore, shutdownController, run } = _createHarness({
      claimedJob: createTestClaimedJob({ state: { completedSteps: 1 } }),
      handlerRun,
    });
    shutdownController.abort();
    await run();
    expect(handlerRun).not.toHaveBeenCalled();
    expect(jobStore.heartbeats).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([_released({ completedSteps: 1 })]);
    expect(jobStore.finishedJobs).toEqual([]);
  });

  it("logs a warning without the error message when a non-abort error is thrown during shutdown", async () => {
    const harness = _createHarness({
      handlerRun: async (context) => {
        await context.saveState({ completedSteps: 1 });
        await _waitForAbort(context.shutdownSignal);
        throw new Error("Save failed for 350 Fifth Avenue");
      },
    });
    await _runAndAbort(harness);
    const { jobStore, logger } = harness;
    expect(jobStore.releasedJobs).toEqual([_released({ completedSteps: 1 })]);
    expect(JSON.stringify(logger.entries)).not.toContain("Fifth Avenue");
    expect(logger.entries).toContainEqual(_errorLogEntry("warn"));
  });

  it("logs a warning without the error message and keeps running when a heartbeat throws", async () => {
    const { jobStore, logger, run } = _createHarness();
    jobStore.heartbeat = async () => {
      throw new Error("Connection reset for 350 Fifth Avenue");
    };
    await run();
    expect(JSON.stringify(logger.entries)).not.toContain("Fifth Avenue");
    expect(logger.entries).toContainEqual(_errorLogEntry("warn"));
    expect(jobStore.finishedJobs).toEqual([
      _finished({ status: "succeeded", result: { completedSteps: 2 } }),
    ]);
  });

  it("does not hang shutdown or log post-stop warnings when a heartbeat is stuck", async () => {
    const stuckHeartbeat = Promise.withResolvers<boolean>();
    const harness = _createHarness({
      handlerRun: async (context) => {
        await _waitForAbort(context.shutdownSignal);
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });
    harness.jobStore.heartbeat = async () => {
      return await stuckHeartbeat.promise;
    };
    await _runAndAbort({ ...harness, delayMs: HEARTBEAT_INTERVAL_MS });
    stuckHeartbeat.reject(new Error("Socket closed for 350 Fifth Avenue"));
    await vi.advanceTimersByTimeAsync(0);
    const { jobStore, logger } = harness;
    expect(jobStore.releasedJobs).toEqual([_released()]);
    expect(logger.entries).not.toContainEqual(
      expect.objectContaining({ level: "warn" }),
    );
  });
});
