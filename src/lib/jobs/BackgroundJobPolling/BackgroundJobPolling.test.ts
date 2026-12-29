/**
 * Pure polling-interval and heartbeat-wake predicate tests for
 * `BackgroundJobPolling`: active status filtering, 60 s stale-heartbeat
 * threshold, server-policy passthrough, 30 s wake cooldown with zero
 * timestamps, and cancelled-in-flight / terminal wake suppression.
 */
import { describe, expect, it } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { BackgroundJobPolling } from "@/lib/jobs/BackgroundJobPolling/BackgroundJobPolling";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";

function _makeJob(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture(overrides),
  );
}

function _shouldWakeAtAge(ageMs: number): boolean {
  const heartbeatAt = new Date(1_000_000).toISOString();
  const running = _makeJob({ status: "running", heartbeat_at: heartbeatAt });
  return BackgroundJobPolling.shouldWake({
    job: running,
    now: 1_000_000 + ageMs,
    lastWokenAt: undefined,
  });
}

describe("BackgroundJobPolling", () => {
  it("reports only queued and running jobs as active with a 2000 ms poll interval", () => {
    const queued = _makeJob({ status: "queued" });
    const running = _makeJob({ status: "running" });
    const succeeded = _makeJob({ status: "succeeded" });
    const failed = _makeJob({ status: "failed" });
    const cancelled = _makeJob({ status: "cancelled" });

    expect(BackgroundJobPolling.isActive(queued)).toBe(true);
    expect(BackgroundJobPolling.isActive(running)).toBe(true);
    expect(
      [succeeded, failed, cancelled, undefined].map((job) => {
        return BackgroundJobPolling.isActive(job);
      }),
    ).toEqual([false, false, false, false]);

    expect(BackgroundJobPolling.getPollInterval(queued)).toBe(2000);
    expect(BackgroundJobPolling.getPollInterval(running)).toBe(2000);
    expect(
      [succeeded, failed, cancelled, undefined].map((job) => {
        return BackgroundJobPolling.getPollInterval(job);
      }),
    ).toEqual([false, false, false, false]);
  });

  it("wakes running jobs only when heartbeat is absent or strictly older than 60000 ms", () => {
    const runningWithoutHeartbeat = _makeJob({
      status: "running",
      heartbeat_at: null,
    });

    expect(_shouldWakeAtAge(-5_000)).toBe(false);
    expect(_shouldWakeAtAge(0)).toBe(false);
    expect(_shouldWakeAtAge(60_000)).toBe(false);
    expect(_shouldWakeAtAge(60_001)).toBe(true);
    expect(
      BackgroundJobPolling.shouldWake({
        job: runningWithoutHeartbeat,
        now: 1_000_000,
        lastWokenAt: undefined,
      }),
    ).toBe(true);
  });

  it("wakes queued jobs regardless of a prior heartbeat timestamp", () => {
    const queuedAfterRelease = _makeJob({
      status: "queued",
      heartbeat_at: new Date(1_000_000).toISOString(),
    });

    expect(
      BackgroundJobPolling.shouldWake({
        job: queuedAfterRelease,
        now: 1_000_000,
        lastWokenAt: undefined,
      }),
    ).toBe(true);
  });

  it("keeps polling and waking past the server 2-minute reclaim threshold and 3 attempts", () => {
    const stalledThirdAttempt = _makeJob({
      status: "running",
      attempt_count: 3,
      heartbeat_at: new Date(1_000_000).toISOString(),
    });

    expect(BackgroundJobPolling.getPollInterval(stalledThirdAttempt)).toBe(
      2000,
    );
    expect(
      BackgroundJobPolling.shouldWake({
        job: stalledThirdAttempt,
        now: 1_000_000 + 180_000,
        lastWokenAt: undefined,
      }),
    ).toBe(true);
  });

  it("enforces the 30000 ms cooldown including zero timestamps and epoch heartbeats", () => {
    const queued = _makeJob({ status: "queued" });
    const runningAtEpoch = _makeJob({
      status: "running",
      heartbeat_at: new Date(0).toISOString(),
    });

    expect(
      BackgroundJobPolling.shouldWake({
        job: queued,
        now: 0,
        lastWokenAt: undefined,
      }),
    ).toBe(true);
    expect(
      BackgroundJobPolling.shouldWake({
        job: queued,
        now: 0,
        lastWokenAt: 0,
      }),
    ).toBe(false);
    expect(
      BackgroundJobPolling.shouldWake({
        job: queued,
        now: 29_999,
        lastWokenAt: 0,
      }),
    ).toBe(false);
    expect(
      BackgroundJobPolling.shouldWake({
        job: queued,
        now: 30_000,
        lastWokenAt: 0,
      }),
    ).toBe(true);
    expect(
      BackgroundJobPolling.shouldWake({
        job: runningAtEpoch,
        now: 60_000,
        lastWokenAt: undefined,
      }),
    ).toBe(false);
    expect(
      BackgroundJobPolling.shouldWake({
        job: runningAtEpoch,
        now: 60_001,
        lastWokenAt: undefined,
      }),
    ).toBe(true);
  });

  it("never wakes terminal, missing, non-finite-clock, or cancelling jobs", () => {
    const queued = _makeJob({ status: "queued" });
    const succeeded = _makeJob({ status: "succeeded" });
    const failed = _makeJob({ status: "failed" });
    const cancelled = _makeJob({ status: "cancelled" });

    expect(
      [succeeded, failed, cancelled, undefined].map((job) => {
        return BackgroundJobPolling.shouldWake({
          job,
          now: 1_000_000,
          lastWokenAt: undefined,
        });
      }),
    ).toEqual([false, false, false, false]);
    expect(
      BackgroundJobPolling.shouldWake({
        job: queued,
        now: Number.NaN,
        lastWokenAt: undefined,
      }),
    ).toBe(false);
    expect(
      BackgroundJobPolling.shouldWake({
        job: queued,
        now: 1_000_000,
        lastWokenAt: undefined,
        isCancelling: true,
      }),
    ).toBe(false);
  });
});
