import { prop } from "@avandar/utils";
import { createTestClaimedJob } from "@job-server/testing/createTestClaimedJob";
import { IDLE_POLL_INTERVAL_MS } from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHarness,
  IDLE_EXIT_MS,
  JOB_ID_1,
  JOB_ID_2,
  makeJob,
} from "./createJobServerRuntime.fixtures";
import type { JobServerRuntime } from "@job-server/createJobServerRuntime/createJobServerRuntime";
import type { ClaimNextResult } from "@job-server/jobStore/JobStore.types";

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
    const { jobStore, exitCodes, runtime, postWake } = createHarness({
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
    const { jobStore, exitCodes, runtime, postWake } = createHarness({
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
    jobStore.queue.push(makeJob(JOB_ID_2));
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
    const { exitCodes, runtime } = createHarness({ activeRuntimes });
    await runtime.app.ready();
    runtime.start();
    await vi.advanceTimersByTimeAsync(0);

    await vi.advanceTimersByTimeAsync(IDLE_EXIT_MS - 1);
    expect(exitCodes).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(exitCodes).toEqual([0]);
  });
});
