import { prop } from "@avandar/utils";
import {
  createJobServerRuntime,
  FORCED_EXIT_MS,
} from "@job-server/createJobServerRuntime/createJobServerRuntime";
import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import {
  CLAIM_NEXT_TIMEOUT_MS,
  FINISH_RETRY_BASE_DELAY_MS,
  IDLE_POLL_INTERVAL_MS,
  SETTLEMENT_TIMEOUT_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import type { JobHandler } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimNextResult } from "@job-server/jobStore/JobStore.types";
import type {
  FakeJobStore,
  FakeJobStoreQueueEntry,
} from "@job-server/testing/createFakeJobStore";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";
import type { LightMyRequestResponse } from "fastify";

const SECRET = "example-shared-secret-0001";
const IDLE_EXIT_MS = 120_000;
const JOB_ID_1 = uuid<"BackgroundJob">("00000000-0000-4000-8000-000000000001");
const JOB_ID_2 = uuid<"BackgroundJob">("00000000-0000-4000-8000-000000000002");

function _makeJob(jobId: BackgroundJob.Id): FakeJobStoreQueueEntry {
  return createTestClaimedJob({ job: { id: jobId } });
}

type CreateHarnessOptions = {
  activeRuntimes: JobServerRuntime[];
  claimedJobs?: readonly FakeJobStoreQueueEntry[];
  handlerRun?: JobHandler<NoopPayload, NoopState>["run"];
  idleExitMs?: number;
  forcedExitMs?: number;
};

function _createHarness(options: Readonly<CreateHarnessOptions>): {
  jobStore: FakeJobStore;
  exitCodes: number[];
  runtime: JobServerRuntime;
  postWake: () => Promise<LightMyRequestResponse>;
} {
  const jobStore = createFakeJobStore(options.claimedJobs ?? []);
  const exitCodes: number[] = [];
  const runtime = createJobServerRuntime({
    jobServerSecret: SECRET,
    idleExitMs: options.idleExitMs ?? IDLE_EXIT_MS,
    forcedExitMs: options.forcedExitMs,
    isLoggingEnabled: false,
    jobStore,
    createHandlerRegistry: () => {
      return createJobHandlerRegistry([
        registerJobHandler(createNoopJobHandler(options.handlerRun)),
      ]);
    },
    onExit: (code) => {
      exitCodes.push(code);
    },
  });
  options.activeRuntimes.push(runtime);
  const postWake = () => {
    return runtime.app.inject({
      method: "POST",
      url: "/wake",
      headers: { authorization: `Bearer ${SECRET}` },
    });
  };
  return { jobStore, exitCodes, runtime, postWake };
}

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

describe("createJobServerRuntime", () => {
  const activeRuntimes: JobServerRuntime[] = [];

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "Date",
      ],
    });
  });

  afterEach(async () => {
    await Promise.all(
      activeRuntimes.splice(0).map((runtime) => {
        return runtime.shutdown("test-cleanup");
      }),
    );
    vi.useRealTimers();
  });

  it("suspends idle exit immediately on POST /wake with a deferred claimNext spanning past idleExitMs", async () => {
    const { jobStore, exitCodes, runtime, postWake } = _createHarness({
      activeRuntimes,
    });
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(IDLE_EXIT_MS - 100);
    const deferredClaim = Promise.withResolvers<ClaimNextResult | undefined>();
    const defaultClaim = jobStore.claimNext;
    let usedDeferred = false;
    jobStore.claimNext = () => {
      if (!usedDeferred) {
        usedDeferred = true;
        return deferredClaim.promise;
      }
      return defaultClaim();
    };

    const wakeResponse = await postWake();
    expect(wakeResponse.statusCode).toBe(202);

    // Cross the original idleExitMs deadline while claimNext is still pending.
    await vi.advanceTimersByTimeAsync(500);
    expect(exitCodes).toEqual([]);

    deferredClaim.resolve({
      kind: "claimed",
      claimedJob: createTestClaimedJob({ job: { id: JOB_ID_1 } }),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.finishedJobs).toHaveLength(1);
    expect(exitCodes).toEqual([]);

    // Idle exit re-arms only after the drain confirms the queue is empty.
    await vi.advanceTimersByTimeAsync(IDLE_EXIT_MS - 1);
    expect(exitCodes).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(exitCodes).toEqual([0]);
  });

  it("suspends idle exit when POST /wake arrives during an in-flight empty poll near idleExitMs", async () => {
    const { jobStore, exitCodes, runtime, postWake } = _createHarness({
      activeRuntimes,
      idleExitMs: IDLE_POLL_INTERVAL_MS * 2 + 200,
    });
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    // Advance to the second 30s empty poll (200ms before idleExitMs).
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);
    const inFlightPoll = Promise.withResolvers<ClaimNextResult | undefined>();
    const defaultClaim = jobStore.claimNext;
    let interceptedPoll = false;
    jobStore.claimNext = () => {
      if (!interceptedPoll) {
        interceptedPoll = true;
        return inFlightPoll.promise;
      }
      return defaultClaim();
    };
    await vi.advanceTimersByTimeAsync(IDLE_POLL_INTERVAL_MS);

    // A job arrives and POST /wake fires while the empty poll is in flight.
    jobStore.queue.push(_makeJob(JOB_ID_2));
    const wakeResponse = await postWake();
    expect(wakeResponse.statusCode).toBe(202);

    // Cross the original idleExitMs while the empty poll is still pending.
    await vi.advanceTimersByTimeAsync(300);
    expect(exitCodes).toEqual([]);

    // Empty poll completes; the pending wake immediately claims JOB_ID_2.
    inFlightPoll.resolve(undefined);
    await vi.advanceTimersByTimeAsync(0);
    const finishedIds = jobStore.finishedJobs.map(prop("jobId"));
    expect(finishedIds).toEqual([JOB_ID_2]);
    expect(exitCodes).toEqual([]);
  });

  it("reaches the original idleExitMs deadline across ordinary 30s empty polls", async () => {
    const { exitCodes, runtime } = _createHarness({ activeRuntimes });
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(IDLE_EXIT_MS - 1);
    expect(exitCodes).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(exitCodes).toEqual([0]);
  });

  it("answers 503 to POST /wake once shutdown starts and does not restart work or timers", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const { jobStore, exitCodes, runtime, postWake } = _createHarness({
      activeRuntimes,
      claimedJobs: [_makeJob(JOB_ID_1)],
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
        await releaseGate.promise;
        context.shutdownSignal.throwIfAborted();
        return { status: "succeeded", result: {} };
      },
    });
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    const shuttingDown = runtime.shutdown("SIGTERM");
    jobStore.queue.push(_makeJob(JOB_ID_2));
    const wakeResponse = await postWake();
    expect(wakeResponse.statusCode).toBe(503);
    expect(wakeResponse.json()).toEqual({ error: "Server is shutting down." });

    releaseGate.resolve();
    const exitCode = await shuttingDown;
    expect(exitCode).toBe(0);
    expect(exitCodes).toEqual([0]);
    expect(jobStore.releasedJobs).toHaveLength(1);
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.queue).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("exits with code 1 and zero unhandled rejections when release fails during shutdown", async () => {
    const { jobStore, exitCodes, runtime } = _createHarness({
      activeRuntimes,
      claimedJobs: [_makeJob(JOB_ID_1)],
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
    jobStore.release = async () => {
      throw Object.assign(new Error("Release failed for 350 Fifth Avenue"), {
        code: "57P01",
      });
    };

    let shutdownExitCode: number | undefined;
    const rejections = await _collectUnhandledRejections(async () => {
      await runtime.app.ready();
      runtime.start();
      await vi.advanceTimersByTimeAsync(0);
      const shuttingDown = runtime.shutdown("SIGTERM");
      await vi.advanceTimersByTimeAsync(FINISH_RETRY_BASE_DELAY_MS * 3);
      shutdownExitCode = await shuttingDown;
    });

    expect(rejections).toEqual([]);
    expect(shutdownExitCode).toBe(1);
    expect(exitCodes).toEqual([1]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("resolves shutdown to 1 when forcedExitTimer reports 1 before steps settle cleanly", async () => {
    const closeGate = Promise.withResolvers<void>();
    const { exitCodes, runtime } = _createHarness({
      activeRuntimes,
      forcedExitMs: 500,
    });
    await runtime.app.ready();
    const closeApp = runtime.app.close.bind(runtime.app);
    // Fastify's close overloads include a listener form that returns
    // undefined, which this async stub cannot satisfy without a cast.
    runtime.app.close = (async () => {
      await closeGate.promise;
      await closeApp();
    }) as typeof runtime.app.close;

    const shuttingDown = runtime.shutdown("SIGTERM");
    await vi.advanceTimersByTimeAsync(500);
    expect(exitCodes).toEqual([1]);

    closeGate.resolve();
    const resolvedExitCode = await shuttingDown;
    expect(resolvedExitCode).toBe(1);
    expect(exitCodes).toEqual([1]);
  });

  it("exits with code 1 and zero unhandled rejections when an in-flight claimNext fails during shutdown", async () => {
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const { jobStore, exitCodes, runtime } = _createHarness({ activeRuntimes });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };

    let shutdownExitCode: number | undefined;
    const rejections = await _collectUnhandledRejections(async () => {
      await runtime.app.ready();
      runtime.start();
      await vi.advanceTimersByTimeAsync(0);
      const shuttingDown = runtime.shutdown("SIGTERM");
      claimGate.reject(
        Object.assign(new Error("Claim failed for 350 Fifth Avenue"), {
          code: "57P01",
        }),
      );
      shutdownExitCode = await shuttingDown;
    });

    expect(rejections).toEqual([]);
    expect(shutdownExitCode).toBe(1);
    expect(exitCodes).toEqual([1]);
    expect(jobStore.releasedJobs).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("exits with code 1 and zero unhandled rejections when an in-flight claimNext times out during shutdown", async () => {
    const hungClaim = Promise.withResolvers<ClaimNextResult | undefined>();
    const { jobStore, exitCodes, runtime } = _createHarness({ activeRuntimes });
    jobStore.claimNext = () => {
      return hungClaim.promise;
    };

    let shutdownExitCode: number | undefined;
    const rejections = await _collectUnhandledRejections(async () => {
      await runtime.app.ready();
      runtime.start();
      await vi.advanceTimersByTimeAsync(0);
      const shuttingDown = runtime.shutdown("SIGTERM");
      await vi.advanceTimersByTimeAsync(CLAIM_NEXT_TIMEOUT_MS);
      shutdownExitCode = await shuttingDown;
      hungClaim.reject(new Error("Late claim failure for 350 Fifth Avenue"));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(rejections).toEqual([]);
    expect(shutdownExitCode).toBe(1);
    expect(exitCodes).toEqual([1]);
    expect(jobStore.releasedJobs).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("releases a late in-flight claimNext with its state without running the handler and exits with code 0", async () => {
    const claimGate = Promise.withResolvers<ClaimNextResult | undefined>();
    const handlerRun = vi.fn<JobHandler<NoopPayload, NoopState>["run"]>(
      async () => {
        return { status: "succeeded", result: {} };
      },
    );
    const { jobStore, exitCodes, runtime } = _createHarness({
      activeRuntimes,
      handlerRun,
    });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };
    const claimedJob = createTestClaimedJob({
      job: { id: JOB_ID_1 },
      state: { cursor: 7 },
    });

    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    const shuttingDown = runtime.shutdown("SIGTERM");
    claimGate.resolve({ kind: "claimed", claimedJob });
    const exitCode = await shuttingDown;

    expect(exitCode).toBe(0);
    expect(exitCodes).toEqual([0]);
    expect(handlerRun).not.toHaveBeenCalled();
    expect(jobStore.finishedJobs).toEqual([]);
    expect(jobStore.releasedJobs).toEqual([
      {
        jobId: JOB_ID_1,
        claimId: claimedJob.claimId,
        state: { cursor: 7 },
      },
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("exits cleanly with code 0 before default FORCED_EXIT_MS when an unresponsive handler settles within settlement timeout", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const { jobStore, exitCodes, runtime } = _createHarness({
      activeRuntimes,
      claimedJobs: [_makeJob(JOB_ID_1)],
      handlerRun: () => {
        return new Promise(() => {
          // Intentionally never settles to exercise unresponsive grace.
        });
      },
    });
    const defaultRelease = jobStore.release;
    let releaseStarted = false;
    jobStore.release = async (params) => {
      releaseStarted = true;
      await releaseGate.promise;
      await defaultRelease(params);
    };

    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    const shuttingDown = runtime.shutdown("SIGTERM");
    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_HANDLER_GRACE_MS);
    expect(releaseStarted).toBe(true);
    expect(exitCodes).toEqual([]);

    await vi.advanceTimersByTimeAsync(SETTLEMENT_TIMEOUT_MS - 1_000);
    expect(exitCodes).toEqual([]);

    releaseGate.resolve();
    const exitCode = await shuttingDown;
    expect(exitCode).toBe(0);
    expect(exitCodes).toEqual([0]);
    expect(jobStore.releasedJobs).toHaveLength(1);
    expect(jobStore.releasedJobs[0]?.jobId).toBe(JOB_ID_1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports exit code 1 at default FORCED_EXIT_MS when shutdown hangs past the forced-exit budget", async () => {
    const closeGate = Promise.withResolvers<void>();
    const { exitCodes, runtime } = _createHarness({ activeRuntimes });
    await runtime.app.ready();
    const closeApp = runtime.app.close.bind(runtime.app);
    // Fastify's close overloads include a listener form that returns
    // undefined, which this async stub cannot satisfy without a cast.
    runtime.app.close = (async () => {
      await closeGate.promise;
      await closeApp();
    }) as typeof runtime.app.close;

    const shuttingDown = runtime.shutdown("SIGTERM");
    await vi.advanceTimersByTimeAsync(FORCED_EXIT_MS - 1);
    expect(exitCodes).toEqual([]);

    await vi.advanceTimersByTimeAsync(1);
    expect(exitCodes).toEqual([1]);

    closeGate.resolve();
    const resolvedExitCode = await shuttingDown;
    expect(resolvedExitCode).toBe(1);
    expect(exitCodes).toEqual([1]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
