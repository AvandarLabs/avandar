import { prop } from "@avandar/utils";
import { createJobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import { createJobHandlerRegistry } from "@job-server/jobHandlers/createJobHandlerRegistry/createJobHandlerRegistry";
import { registerJobHandler } from "@job-server/jobHandlers/registerJobHandler/registerJobHandler";
import { createFakeJobStore } from "@job-server/testing/createFakeJobStore";
import { createNoopJobHandler } from "@job-server/testing/createNoopJobHandler";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { IDLE_POLL_INTERVAL_MS } from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CreateJobServerRuntimeTestFixtures } from "./CreateJobServerRuntimeTestFixtures";
import type { JobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import type { ClaimNextResult } from "@job-server/jobStore/JobStore.types";
import type { FakeJobStore } from "@job-server/testing/createFakeJobStore";
import type { LightMyRequestResponse } from "fastify";

type CreateLoggedHarnessResult = {
  jobStore: FakeJobStore;
  exitCodes: number[];
  logLines: string[];
  runtime: JobServerRuntime;
  postWake: () => Promise<LightMyRequestResponse>;
};

function _createLoggedHarness(
  activeRuntimes: JobServerRuntime[],
): CreateLoggedHarnessResult {
  const jobStore = createFakeJobStore([]);
  const exitCodes: number[] = [];
  const logLines: string[] = [];
  const runtime = createJobServerRuntime({
    jobServerSecret: CreateJobServerRuntimeTestFixtures.SECRET,
    idleExitMs: CreateJobServerRuntimeTestFixtures.IDLE_EXIT_MS,
    isLoggingEnabled: true,
    logDestination: {
      write: (message) => {
        logLines.push(message);
      },
    },
    jobStore,
    createHandlerRegistry: () => {
      return createJobHandlerRegistry([
        registerJobHandler(createNoopJobHandler()),
      ]);
    },
    onExit: (code) => {
      exitCodes.push(code);
    },
  });
  activeRuntimes.push(runtime);
  const postWake = () => {
    return runtime.app.inject({
      method: "POST",
      url: "/wake",
      headers: {
        authorization: `Bearer ${CreateJobServerRuntimeTestFixtures.SECRET}`,
      },
    });
  };
  return { jobStore, exitCodes, logLines, runtime, postWake };
}

function _parseLogRecords(
  lines: readonly string[],
): Array<Record<string, unknown>> {
  return lines.map((line) => {
    const record: Record<string, unknown> = JSON.parse(line);
    return record;
  });
}

describe("createJobServerRuntime idle exit and wake", () => {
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
    const { jobStore, exitCodes, runtime, postWake } =
      CreateJobServerRuntimeTestFixtures.createHarness({
        activeRuntimes,
      });
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(
      CreateJobServerRuntimeTestFixtures.IDLE_EXIT_MS - 100,
    );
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
      claimedJob: createTestClaimedJob({
        job: { id: CreateJobServerRuntimeTestFixtures.JOB_ID_1 },
      }),
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(jobStore.finishedJobs).toHaveLength(1);
    expect(exitCodes).toEqual([]);

    // Idle exit re-arms only after the drain confirms the queue is empty.
    await vi.advanceTimersByTimeAsync(
      CreateJobServerRuntimeTestFixtures.IDLE_EXIT_MS - 1,
    );
    expect(exitCodes).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(exitCodes).toEqual([0]);
  });

  it("suspends idle exit when POST /wake arrives during an in-flight empty poll near idleExitMs", async () => {
    const { jobStore, exitCodes, runtime, postWake } =
      CreateJobServerRuntimeTestFixtures.createHarness({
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
    jobStore.queue.push(
      CreateJobServerRuntimeTestFixtures.makeJob(
        CreateJobServerRuntimeTestFixtures.JOB_ID_2,
      ),
    );
    const wakeResponse = await postWake();
    expect(wakeResponse.statusCode).toBe(202);

    // Cross the original idleExitMs while the empty poll is still pending.
    await vi.advanceTimersByTimeAsync(300);
    expect(exitCodes).toEqual([]);

    // Empty poll completes; the pending wake immediately claims JOB_ID_2.
    inFlightPoll.resolve(undefined);
    await vi.advanceTimersByTimeAsync(0);
    const finishedIds = jobStore.finishedJobs.map(prop("jobId"));
    expect(finishedIds).toEqual([CreateJobServerRuntimeTestFixtures.JOB_ID_2]);
    expect(exitCodes).toEqual([]);
  });

  it("reaches the original idleExitMs deadline across ordinary 30s empty polls", async () => {
    const { exitCodes, runtime } =
      CreateJobServerRuntimeTestFixtures.createHarness({ activeRuntimes });
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(
      CreateJobServerRuntimeTestFixtures.IDLE_EXIT_MS - 1,
    );
    expect(exitCodes).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(exitCodes).toEqual([0]);
  });

  it("logs Claiming a job failed yet still accepts POST /wake and exits 0 on idle when claimNext rejects", async () => {
    const { jobStore, exitCodes, logLines, runtime, postWake } =
      _createLoggedHarness(activeRuntimes);
    jobStore.claimNext = () => {
      return Promise.reject(new Error("synthetic claim RPC failure"));
    };
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    const wakeResponse = await postWake();
    expect(wakeResponse.statusCode).toBe(202);

    await vi.advanceTimersByTimeAsync(
      CreateJobServerRuntimeTestFixtures.IDLE_EXIT_MS,
    );
    expect(exitCodes).toEqual([0]);

    const entries = _parseLogRecords(logLines);
    expect(entries).toContainEqual(
      expect.objectContaining({
        level: 50,
        msg: "Claiming a job failed.",
      }),
    );
    expect(entries).toContainEqual(
      expect.objectContaining({
        msg: "Shutting down.",
        reason: "idle",
      }),
    );
  });

  it("logs idle shutdown before logging HTTP close failure and exiting 1", async () => {
    const { exitCodes, logLines, runtime } =
      _createLoggedHarness(activeRuntimes);
    await runtime.app.ready();
    vi.spyOn(runtime.app, "close").mockRejectedValueOnce(
      new Error("synthetic close failure"),
    );
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(
      CreateJobServerRuntimeTestFixtures.IDLE_EXIT_MS,
    );
    expect(exitCodes).toEqual([1]);

    const entries = _parseLogRecords(logLines);
    const shutdownIndex = entries.findIndex((entry) => {
      return entry.msg === "Shutting down." && entry.reason === "idle";
    });
    const closeFailureIndex = entries.findIndex((entry) => {
      return (
        entry.level === 50 &&
        entry.msg === "Closing the HTTP server failed during shutdown."
      );
    });
    expect(shutdownIndex).toBeGreaterThanOrEqual(0);
    expect(closeFailureIndex).toBeGreaterThan(shutdownIndex);
  });
});
