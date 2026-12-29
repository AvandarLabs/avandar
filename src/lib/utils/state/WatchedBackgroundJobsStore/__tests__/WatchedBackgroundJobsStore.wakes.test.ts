/**
 * Wake reservation, 30 s cooldown, single-flight suppression, handover
 * preservation, and failure/stale-finally safety tests for
 * `WatchedBackgroundJobsStore`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { WatchedJobLease } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";

const JOB_ID = "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
const SCOPE_A: JobScope = {
  platform: "web",
  userId: "user-a",
  generation: 1,
};
const SCOPE_B: JobScope = {
  platform: "web",
  userId: "user-b",
  generation: 1,
};

function _makeJob(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture({ id: JOB_ID, ...overrides }),
  );
}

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

async function _activateWebSession(userId: string): Promise<JobScope> {
  JobSession.__configureForTests({
    now: () => {
      return 10_000;
    },
    isOnline: () => {
      return true;
    },
    eventTarget: new EventTarget(),
    waitForPlatform: async () => {
      return "web";
    },
    isDesktopHost: () => {
      return false;
    },
    readWebSession: async () => {
      return { kind: "session", userId, expiresAt: 70_000 };
    },
    refreshWebSession: async () => {
      return { kind: "session", userId, expiresAt: 70_000 };
    },
  });
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
  return JobSession.getSnapshot().scope!;
}

describe("WatchedBackgroundJobsStore wake budget", () => {
  beforeEach(() => {
    WatchedBackgroundJobsStore.__resetForTests();
    JobSession.__resetForTests();
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  afterEach(() => {
    WatchedBackgroundJobsStore.__resetForTests();
    JobSession.__resetForTests();
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  it("enforces 30000 ms minimum cooldown with zero timestamps and includes failed attempts", () => {
    const queued = _makeJob({ status: "queued" });
    const lease = _startVerifiedWatch({
      scope: SCOPE_A,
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
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.lastWokenAt).toBe(
      30_000,
    );
  });

  it("blocks overlapping wakes past 30 s while one is in flight and settles only the matching flight", () => {
    const queued = _makeJob({ status: "queued" });
    const lease1 = _startVerifiedWatch({
      scope: SCOPE_A,
      subscriber: "sub-1",
      job: queued,
    });

    expect(WatchedBackgroundJobsStore.reserveWake(lease1, 0)).toBe(true);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.wakeInFlight).toBe(
      true,
    );

    // Next read lease arrives after 35 s while lease1's wake stays in flight.
    const lease2 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease2, queued);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 35_000)).toBe(false);

    // Settling with non-matching lease2 cannot release lease1's flight.
    WatchedBackgroundJobsStore.settleWake(lease2);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.wakeInFlight).toBe(
      true,
    );
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 35_000)).toBe(false);

    // Matching lease1 releases the flight; now lease2 can reserve at 35 s.
    WatchedBackgroundJobsStore.settleWake(lease1);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.wakeInFlight).toBe(
      false,
    );
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 35_000)).toBe(true);

    // Duplicate stale settleWake(lease1) cannot clear lease2's active flight.
    WatchedBackgroundJobsStore.settleWake(lease1);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.wakeInFlight).toBe(
      true,
    );
  });

  it("preserves cooldown across observer handover, running-to-queued release, and reclaim", () => {
    const stalledRunning = _makeJob({
      status: "running",
      attempt_count: 1,
      heartbeat_at: new Date(0).toISOString(),
    });
    const releasedQueued = _makeJob({
      status: "queued",
      attempt_count: 1,
      heartbeat_at: new Date(10_000).toISOString(),
    });
    const reclaimedRunning = _makeJob({
      status: "running",
      attempt_count: 2,
      heartbeat_at: new Date(0).toISOString(),
    });

    const lease1 = _startVerifiedWatch({
      scope: SCOPE_A,
      subscriber: "sub-1",
      job: stalledRunning,
    });
    WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-2");

    expect(WatchedBackgroundJobsStore.reserveWake(lease1, 70_000)).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease1);

    // Hand over to sub-2 and transition running -> queued -> reclaimed running.
    WatchedBackgroundJobsStore.release(SCOPE_A, JOB_ID, "sub-1");
    const lease2 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease2, releasedQueued);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 99_999)).toBe(false);

    const lease3 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease3, reclaimedRunning);
    expect(WatchedBackgroundJobsStore.reserveWake(lease3, 99_999)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(lease3, 100_000)).toBe(true);

    // Stale finally from sub-1 cannot clear sub-2's active flight.
    WatchedBackgroundJobsStore.settleWake(lease1);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.wakeInFlight).toBe(
      true,
    );
    WatchedBackgroundJobsStore.settleWake(lease3);

    // Independent scope keeps its own wake budget.
    const scopeBLease = _startVerifiedWatch({
      scope: SCOPE_B,
      subscriber: "sub-b",
      job: releasedQueued,
    });
    expect(WatchedBackgroundJobsStore.reserveWake(scopeBLease, 70_000)).toBe(
      true,
    );
  });

  it("never wakes unverified, stale, terminal, fresh-heartbeat, or cancelled-in-flight watches", () => {
    const queued = _makeJob({ status: "queued" });
    const freshRunning = _makeJob({
      status: "running",
      heartbeat_at: new Date(100_000).toISOString(),
    });
    const succeeded = _makeJob({ status: "succeeded" });

    // Unverified (no acceptRead yet).
    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1");
    const unverifiedLease = WatchedBackgroundJobsStore.beginRead(
      SCOPE_A,
      JOB_ID,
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
    const activeLease = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(activeLease, queued);
    const cancelLease = WatchedBackgroundJobsStore.beginCancel(
      SCOPE_A,
      JOB_ID,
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
      SCOPE_A,
      JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(postCancelLease, succeeded);
    expect(
      WatchedBackgroundJobsStore.reserveWake(postCancelLease, 200_000),
    ).toBe(false);
  });

  it("refuses to wake an unverified subsequent lease until acceptRead verifies it", () => {
    const queued = _makeJob({ status: "queued" });
    const lease1 = _startVerifiedWatch({
      scope: SCOPE_A,
      subscriber: "sub-1",
      job: queued,
    });
    expect(lease1.readSequence).toBe(1);

    // Next beginRead has stale lastRow from lease1 but has not been verified.
    const lease2 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 10_000)).toBe(false);

    expect(WatchedBackgroundJobsStore.acceptRead(lease2, queued)).toBe(true);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 10_000)).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease2);
  });

  it("blocks reads and wakes while JobSession is suspended and preserves cooldown after recheck", async () => {
    const queued = _makeJob({ status: "queued" });
    const liveScope = await _activateWebSession("user-a");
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
      WatchedBackgroundJobsStore.beginRead(liveScope, JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.reserveWake(lease1, 50_000)).toBe(false);

    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("ready");

    const lease2 = WatchedBackgroundJobsStore.beginRead(liveScope, JOB_ID)!;
    expect(WatchedBackgroundJobsStore.acceptRead(lease2, queued)).toBe(true);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 39_999)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(lease2, 40_000)).toBe(true);
    WatchedBackgroundJobsStore.settleWake(lease2);
  });
});
