/**
 * Wake reservation, 30 s cooldown, single-flight suppression, handover
 * preservation, and failure/stale-finally safety tests for
 * `WatchedBackgroundJobsStore`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import {
  activateStoreWebSession,
  makeWatchedJobFixture,
  resetWatchedStoreTestState,
  STORE_TEST_JOB_ID,
} from "./WatchedBackgroundJobsStore.testHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { WatchedJobLease } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";

function _startVerifiedWatch(options: {
  scope: JobScope;
  subscriber: string;
  job: BackgroundJob.T;
}): WatchedJobLease {
  const { scope, subscriber, job } = options;
  WatchedBackgroundJobsStore.follow(scope, job.id);
  WatchedBackgroundJobsStore.claim(scope, job.id, subscriber);
  const lease = WatchedBackgroundJobsStore.beginRead(scope, job.id)!;
  WatchedBackgroundJobsStore.acceptRead(lease, job);
  return lease;
}

describe("WatchedBackgroundJobsStore wake budget", () => {
  beforeEach(() => {
    resetWatchedStoreTestState();
  });

  afterEach(() => {
    resetWatchedStoreTestState();
  });

  it("enforces 30000 ms minimum cooldown with zero timestamps and includes failed attempts", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const queued = makeWatchedJobFixture({ status: "queued" });
    const lease = _startVerifiedWatch({
      scope: scopeA,
      subscriber: "sub-1",
      job: queued,
    });

    const reservationsAt = (timestamps: readonly number[]): boolean[] => {
      return timestamps.map((timestamp) => {
        const reserved = WatchedBackgroundJobsStore.reserveWake(
          lease,
          timestamp,
        );
        if (reserved) {
          // Attempt settles (including failure) while preserving lastWokenAt.
          WatchedBackgroundJobsStore.settleWake(lease);
        }
        return reserved;
      });
    };

    expect(reservationsAt([0, 0, 29_999, 30_000])).toEqual([
      true,
      false,
      false,
      true,
    ]);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.lastWokenAt,
    ).toBe(30_000);
  });

  it("blocks overlapping wakes past 30 s while one is in flight and settles only the matching flight", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const queued = makeWatchedJobFixture({ status: "queued" });
    const lease1 = _startVerifiedWatch({
      scope: scopeA,
      subscriber: "sub-1",
      job: queued,
    });

    expect(WatchedBackgroundJobsStore.reserveWake(lease1, 0)).toBe(true);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.wakeInFlight,
    ).toBe(true);

    // Next read lease arrives after 35 s while lease1's wake stays in flight.
    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease2, queued);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 35_000)).toBe(false);

    // Settling with non-matching lease2 cannot release lease1's flight.
    WatchedBackgroundJobsStore.settleWake(lease2);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.wakeInFlight,
    ).toBe(true);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 35_000)).toBe(false);

    // Matching lease1 releases the flight; now lease2 can reserve at 35 s.
    WatchedBackgroundJobsStore.settleWake(lease1);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.wakeInFlight,
    ).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 35_000)).toBe(true);

    // Duplicate stale settleWake(lease1) cannot clear lease2's active flight.
    WatchedBackgroundJobsStore.settleWake(lease1);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.wakeInFlight,
    ).toBe(true);
  });

  it("preserves cooldown across observer handover, running-to-queued release, and reclaim", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const stalledRunning = makeWatchedJobFixture({
      status: "running",
      attempt_count: 1,
      heartbeat_at: new Date(0).toISOString(),
    });
    const releasedQueued = makeWatchedJobFixture({
      status: "queued",
      attempt_count: 1,
      heartbeat_at: new Date(10_000).toISOString(),
    });
    const reclaimedRunning = makeWatchedJobFixture({
      status: "running",
      attempt_count: 2,
      heartbeat_at: new Date(0).toISOString(),
    });

    const lease1 = _startVerifiedWatch({
      scope: scopeA,
      subscriber: "sub-1",
      job: stalledRunning,
    });
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-2");

    expect(WatchedBackgroundJobsStore.reserveWake(lease1, 70_000)).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease1);

    // Hand over to sub-2 and transition running -> queued -> reclaimed running.
    WatchedBackgroundJobsStore.release(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease2, releasedQueued);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 99_999)).toBe(false);

    const lease3 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease3, reclaimedRunning);
    expect(WatchedBackgroundJobsStore.reserveWake(lease3, 99_999)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(lease3, 100_000)).toBe(true);

    // Stale finally from sub-1 cannot clear sub-2's active flight.
    WatchedBackgroundJobsStore.settleWake(lease1);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.wakeInFlight,
    ).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease3);

    // Independent scope keeps its own wake budget.
    const scopeB = await activateStoreWebSession("user-b");
    const scopeBLease = _startVerifiedWatch({
      scope: scopeB,
      subscriber: "sub-b",
      job: releasedQueued,
    });
    expect(WatchedBackgroundJobsStore.reserveWake(scopeBLease, 70_000)).toBe(
      true,
    );
  });

  it("never wakes unverified, stale, terminal, fresh-heartbeat, or cancelled-in-flight watches", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const queued = makeWatchedJobFixture({ status: "queued" });
    const freshRunning = makeWatchedJobFixture({
      status: "running",
      heartbeat_at: new Date(100_000).toISOString(),
    });
    const succeeded = makeWatchedJobFixture({ status: "succeeded" });

    // Unverified (no acceptRead yet).
    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const unverifiedLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(
      WatchedBackgroundJobsStore.reserveWake(unverifiedLease, 100_000),
    ).toBe(false);

    // Fresh heartbeat running row does not qualify.
    WatchedBackgroundJobsStore.acceptRead(unverifiedLease, freshRunning);
    expect(
      WatchedBackgroundJobsStore.reserveWake(unverifiedLease, 160_000),
    ).toBe(false);

    // Cancelled-in-flight watch cannot wake even when queued.
    const activeLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(activeLease, queued);
    const cancelLease = WatchedBackgroundJobsStore.beginCancel(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.reserveWake(activeLease, 200_000)).toBe(
      false,
    );
    WatchedBackgroundJobsStore.settleCancel(cancelLease, "transient");

    // Stale lease from earlier read cannot wake.
    expect(
      WatchedBackgroundJobsStore.reserveWake(unverifiedLease, 200_000),
    ).toBe(false);

    // Terminal transition permanently blocks waking.
    const postCancelLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(postCancelLease, succeeded);
    expect(
      WatchedBackgroundJobsStore.reserveWake(postCancelLease, 200_000),
    ).toBe(false);
  });

  it("refuses to wake an unverified subsequent lease until acceptRead verifies it", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const queued = makeWatchedJobFixture({ status: "queued" });
    const lease1 = _startVerifiedWatch({
      scope: scopeA,
      subscriber: "sub-1",
      job: queued,
    });
    expect(lease1.readSequence).toBe(1);

    // Next beginRead has stale lastRow from lease1 but has not been verified.
    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 10_000)).toBe(false);

    expect(WatchedBackgroundJobsStore.acceptRead(lease2, queued)).toBe(true);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 10_000)).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease2);
  });

  it("blocks reads and wakes while JobSession is suspended and preserves cooldown after recheck", async () => {
    const queued = makeWatchedJobFixture({ status: "queued" });
    const liveScope = await activateStoreWebSession("user-a");
    const readyRevision = JobSession.getSnapshot().revision;

    const lease1 = _startVerifiedWatch({
      scope: liveScope,
      subscriber: "sub-1",
      job: queued,
    });
    expect(WatchedBackgroundJobsStore.reserveWake(lease1, 10_000)).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease1);

    JobSession.suspend({ scope: liveScope, revision: readyRevision });
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScope, STORE_TEST_JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.reserveWake(lease1, 50_000)).toBe(false);

    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("ready");

    const lease2 = WatchedBackgroundJobsStore.beginRead(
      liveScope,
      STORE_TEST_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.acceptRead(lease2, queued)).toBe(true);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 39_999)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 40_000)).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease2);
  });
});
