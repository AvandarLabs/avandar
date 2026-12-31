import { FORCED_EXIT_MS } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import {
  CLAIM_NEXT_TIMEOUT_MS,
  FINISH_RETRY_BASE_DELAY_MS,
  SETTLEMENT_TIMEOUT_MS,
  UNRESPONSIVE_HANDLER_GRACE_MS,
} from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectUnhandledRejections } from "./collectUnhandledRejections";
import { CreateJobServerRuntimeTestFixtures } from "./CreateJobServerRuntimeTestFixtures";
import type { JobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import type { JobHandler } from "@job-server/jobHandlers/JobHandler.types";
import type { ClaimNextResult } from "@job-server/jobStore/JobStore.types";
import type {
  NoopPayload,
  NoopState,
} from "@job-server/testing/createNoopJobHandler";

describe("createJobServerRuntime shutdown", () => {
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

  it("answers 503 to POST /wake once shutdown starts and does not restart work or timers", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const { jobStore, exitCodes, runtime, postWake } =
      CreateJobServerRuntimeTestFixtures.createHarness({
        activeRuntimes,
        claimedJobs: [
          CreateJobServerRuntimeTestFixtures.makeJob(
            CreateJobServerRuntimeTestFixtures.JOB_ID_1,
          ),
        ],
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
    jobStore.queue.push(
      CreateJobServerRuntimeTestFixtures.makeJob(
        CreateJobServerRuntimeTestFixtures.JOB_ID_2,
      ),
    );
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
    const { jobStore, exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({
        activeRuntimes,
        claimedJobs: [
          CreateJobServerRuntimeTestFixtures.makeJob(
            CreateJobServerRuntimeTestFixtures.JOB_ID_1,
          ),
        ],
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
    const rejections = await collectUnhandledRejections(async () => {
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
    const { exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({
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
    const { jobStore, exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({ activeRuntimes });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };

    let shutdownExitCode: number | undefined;
    const rejections = await collectUnhandledRejections(async () => {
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
    const { jobStore, exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({ activeRuntimes });
    jobStore.claimNext = () => {
      return hungClaim.promise;
    };

    let shutdownExitCode: number | undefined;
    const rejections = await collectUnhandledRejections(async () => {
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
    const { jobStore, exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({
        activeRuntimes,
        handlerRun,
      });
    jobStore.claimNext = () => {
      return claimGate.promise;
    };
    const claimedJob = createTestClaimedJob({
      job: { id: CreateJobServerRuntimeTestFixtures.JOB_ID_1 },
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
        jobId: CreateJobServerRuntimeTestFixtures.JOB_ID_1,
        claimId: claimedJob.claimId,
        state: { cursor: 7 },
      },
    ]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("exits cleanly with code 0 before default FORCED_EXIT_MS when an unresponsive handler settles within settlement timeout", async () => {
    const releaseGate = Promise.withResolvers<void>();
    const { jobStore, exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({
        activeRuntimes,
        claimedJobs: [
          CreateJobServerRuntimeTestFixtures.makeJob(
            CreateJobServerRuntimeTestFixtures.JOB_ID_1,
          ),
        ],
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
    expect(jobStore.releasedJobs[0]?.jobId).toBe(
      CreateJobServerRuntimeTestFixtures.JOB_ID_1,
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports exit code 1 at default FORCED_EXIT_MS when shutdown hangs past the forced-exit budget", async () => {
    const closeGate = Promise.withResolvers<void>();
    const { exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({ activeRuntimes });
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
