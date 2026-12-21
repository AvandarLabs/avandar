import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createRecordingLogger } from "@job-server/testing/createRecordingLogger";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { runClaimedJob } from "@job-server/workLoop/runClaimedJob/runClaimedJob";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { JobHandler } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimedJob } from "@job-server/jobStore/JobStore.types";
import type { FakeJobStore } from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { RecordingLogger } from "@job-server/testing/createRecordingLogger";

const HEARTBEAT_INTERVAL_MS = 15_000;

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
    options.hasHandler === false ?
      []
    : [registerJobHandler(createNoopJobHandler(options.handlerRun))];
  return {
    jobStore,
    logger,
    shutdownController,
    run: async () => {
      await runClaimedJob({
        claimedJob: options.claimedJob ?? createTestClaimedJob(),
        handlerRegistry: createJobHandlerRegistry(handlers),
        jobStore,
        logger,
        shutdownSignal: shutdownController.signal,
        heartbeatIntervalMs: HEARTBEAT_INTERVAL_MS,
      });
    },
  };
}

describe("runClaimedJob", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("runs the handler and finishes the job with its outcome", async () => {
    const harness = _createHarness();

    await harness.run();

    expect(harness.jobStore.heartbeats).toEqual([
      { jobId: expect.any(String), progressCurrent: 2, progressTotal: 2 },
    ]);
    expect(harness.jobStore.savedStates).toEqual([
      { jobId: expect.any(String), state: { completedSteps: 2 } },
    ]);
    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: expect.any(String),
        outcome: { status: "succeeded", result: { completedSteps: 2 } },
      },
    ]);
  });

  it("writes a heartbeat every 15 seconds while the handler runs", async () => {
    const { promise: handlerCanFinish, resolve: finishHandler } =
      Promise.withResolvers<void>();
    const harness = _createHarness({
      handlerRun: async () => {
        await handlerCanFinish;
        return { status: "succeeded", result: {} };
      },
    });

    const running = harness.run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    expect(harness.jobStore.heartbeats).toHaveLength(2);

    finishHandler();
    await running;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS * 2);
    expect(harness.jobStore.heartbeats).toHaveLength(2);
  });

  it("treats a false heartbeat as cancelled, whatever the handler returns", async () => {
    const { promise: handlerCanFinish, resolve: finishHandler } =
      Promise.withResolvers<void>();
    const harness = _createHarness({
      handlerRun: async () => {
        await handlerCanFinish;
        return { status: "succeeded", result: {} };
      },
    });
    harness.jobStore.isJobStillRunning = false;

    const running = harness.run();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_INTERVAL_MS);
    finishHandler();
    await running;

    expect(harness.jobStore.finishedJobs).toEqual([
      { jobId: expect.any(String), outcome: { status: "cancelled" } },
    ]);
  });

  it("tells the handler a reported progress hit a cancelled job", async () => {
    const harness = _createHarness();
    harness.jobStore.isJobStillRunning = false;

    await harness.run();

    expect(harness.jobStore.savedStates).toEqual([]);
    expect(harness.jobStore.finishedJobs).toEqual([
      { jobId: expect.any(String), outcome: { status: "cancelled" } },
    ]);
  });

  it("releases the job with its latest saved state when the server shuts down", async () => {
    const harness = _createHarness({
      handlerRun: async (context) => {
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
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });

    const running = harness.run();
    await vi.advanceTimersByTimeAsync(0);
    harness.shutdownController.abort();
    await running;

    expect(harness.jobStore.releasedJobs).toEqual([
      { jobId: expect.any(String), state: { completedSteps: 1 } },
    ]);
    expect(harness.jobStore.finishedJobs).toEqual([]);
  });

  it("fails a job whose type has no handler", async () => {
    const harness = _createHarness({ hasHandler: false });

    await harness.run();

    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: expect.any(String),
        outcome: { status: "failed", errorCode: "unsupported_job_type" },
      },
    ]);
  });

  it("fails a job whose stored payload does not parse", async () => {
    const harness = _createHarness({
      claimedJob: createTestClaimedJob({ payload: null }),
    });

    await harness.run();

    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: expect.any(String),
        outcome: { status: "failed", errorCode: "invalid_payload" },
      },
    ]);
  });

  it("gives up when the handler throws on the last attempt", async () => {
    const harness = _createHarness({
      claimedJob: createTestClaimedJob({ job: { attemptCount: 3 } }),
      handlerRun: async () => {
        throw new Error("Lookup failed for 350 Fifth Avenue");
      },
    });

    await harness.run();

    expect(harness.jobStore.finishedJobs).toEqual([
      {
        jobId: expect.any(String),
        outcome: { status: "failed", errorCode: "gave_up" },
      },
    ]);
  });

  it("leaves the job running for a later retry when the handler throws earlier", async () => {
    const harness = _createHarness({
      handlerRun: async () => {
        throw new Error("Lookup failed for 350 Fifth Avenue");
      },
    });

    await harness.run();

    expect(harness.jobStore.finishedJobs).toEqual([]);
    expect(harness.jobStore.releasedJobs).toEqual([]);
  });

  it("never logs an error's message", async () => {
    const harness = _createHarness({
      handlerRun: async () => {
        throw new Error("Lookup failed for 350 Fifth Avenue");
      },
    });

    await harness.run();

    expect(JSON.stringify(harness.logger.entries)).not.toContain(
      "Fifth Avenue",
    );
    expect(harness.logger.entries).toContainEqual(
      expect.objectContaining({
        level: "error",
        details: expect.objectContaining({ errorName: "Error" }),
      }),
    );
  });
});
