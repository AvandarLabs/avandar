/**
 * Cancellation lease reservation, incarnation/revision/attempt fencing, read
 * sequence invalidation, refusal/transient confirmation, and handover orphan
 * settlement unit tests for `WatchedBackgroundJobsStore`.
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

function _makeJob(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture({ id: JOB_ID, ...overrides }),
  );
}

function _startActiveWatch(options: {
  scope: JobScope;
  subscriber: string;
  job?: BackgroundJob.T;
}): WatchedJobLease {
  const job = options.job ?? _makeJob({ status: "running" });
  WatchedBackgroundJobsStore.follow(options.scope, job.id);
  WatchedBackgroundJobsStore.claim(options.scope, job.id, options.subscriber);
  const lease = WatchedBackgroundJobsStore.beginRead(options.scope, job.id)!;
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

describe("WatchedBackgroundJobsStore cancellation leases", () => {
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

  it("reserves one cancel lease at a time and requires a confirmed active row", () => {
    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1");
    expect(
      WatchedBackgroundJobsStore.beginCancel(SCOPE_A, JOB_ID),
    ).toBeUndefined();

    const readLease = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(
      readLease,
      _makeJob({ status: "running" }),
    );

    const cancelLease = WatchedBackgroundJobsStore.beginCancel(SCOPE_A, JOB_ID);
    expect(cancelLease).toMatchObject({
      scope: SCOPE_A,
      remoteId: JOB_ID,
      attempt: 1,
    });
    expect(
      WatchedBackgroundJobsStore.beginCancel(SCOPE_A, JOB_ID),
    ).toBeUndefined();
    expect(
      WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.cancellation.status,
    ).toBe("pending");
  });

  it("invalidates prior read sequence on settleCancel so delayed pre-cancel reads are rejected", () => {
    _startActiveWatch({ scope: SCOPE_A, subscriber: "sub-1" });
    const preCancelPoll = WatchedBackgroundJobsStore.beginRead(
      SCOPE_A,
      JOB_ID,
    )!;
    const cancelLease = WatchedBackgroundJobsStore.beginCancel(
      SCOPE_A,
      JOB_ID,
    )!;

    WatchedBackgroundJobsStore.settleCancel(cancelLease, "accepted");
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        preCancelPoll,
        _makeJob({ status: "running", progress_current: 5 }),
      ),
    ).toBe(false);

    const freshRead = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    expect(freshRead.readSequence).toBeGreaterThan(preCancelPoll.readSequence);
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        freshRead,
        _makeJob({ status: "cancelled" }),
      ),
    ).toBe(true);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.status).toBe(
      "settled",
    );
  });

  it("holds refusal feedback until fresh active confirmation and blocks premature retry", () => {
    _startActiveWatch({ scope: SCOPE_A, subscriber: "sub-1" });
    const cancelLease = WatchedBackgroundJobsStore.beginCancel(
      SCOPE_A,
      JOB_ID,
    )!;

    WatchedBackgroundJobsStore.settleCancel(cancelLease, "refused");
    const awaiting = WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID);
    expect(awaiting?.cancellation).toEqual({
      status: "idle",
      awaitingConfirmation: true,
      feedback: undefined,
      attempt: 1,
    });
    expect(
      WatchedBackgroundJobsStore.beginCancel(SCOPE_A, JOB_ID),
    ).toBeUndefined();

    const freshRead = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        freshRead,
        _makeJob({ status: "running" }),
      ),
    ).toBe(true);
    expect(
      WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.cancellation,
    ).toEqual({
      status: "idle",
      awaitingConfirmation: false,
      feedback: "refused",
      attempt: 1,
    });
    const retryLease = WatchedBackgroundJobsStore.beginCancel(SCOPE_A, JOB_ID);
    expect(retryLease?.attempt).toBe(2);
  });

  it("fences superseded cancel leases across handover, newer attempt, and session revision", async () => {
    const scope = await _activateWebSession("user-a");
    _startActiveWatch({ scope, subscriber: "sub-1" });
    WatchedBackgroundJobsStore.claim(scope, JOB_ID, "sub-2");
    const oldCancel = WatchedBackgroundJobsStore.beginCancel(scope, JOB_ID)!;

    // Handover bumps incarnation so oldCancel cannot settle or mutate.
    WatchedBackgroundJobsStore.release(scope, JOB_ID, "sub-1");
    const versionAfterRelease = WatchedBackgroundJobsStore.getVersion();
    WatchedBackgroundJobsStore.settleCancel(oldCancel, "refused");
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterRelease);
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_ID)?.cancellation.status,
    ).toBe("pending");

    // Next owner's fresh active read settles orphaned pending state.
    const nextRead = WatchedBackgroundJobsStore.beginRead(scope, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(
      nextRead,
      _makeJob({ status: "running" }),
    );
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_ID)?.cancellation.status,
    ).toBe("idle");

    // Newer attempt cannot be disturbed by oldCancel.
    const secondCancel = WatchedBackgroundJobsStore.beginCancel(scope, JOB_ID)!;
    expect(secondCancel.attempt).toBe(2);
    WatchedBackgroundJobsStore.settleCancel(oldCancel, "transient");
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_ID)?.cancellation.status,
    ).toBe("pending");

    // Session suspension fences secondCancel. Reconnect read settles it.
    JobSession.suspend(secondCancel);
    const versionWhileSuspended = WatchedBackgroundJobsStore.getVersion();
    WatchedBackgroundJobsStore.settleCancel(secondCancel, "accepted");
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionWhileSuspended);

    await JobSession.recheck();
    const afterReconnectRead = WatchedBackgroundJobsStore.beginRead(
      scope,
      JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(
      afterReconnectRead,
      _makeJob({ status: "running" }),
    );
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_ID)?.cancellation.status,
    ).toBe("idle");
  });

  it("orphans an abandoned in-flight cancel for fresh read settlement and no-ops after handover", () => {
    _startActiveWatch({ scope: SCOPE_A, subscriber: "sub-1" });
    const lease = WatchedBackgroundJobsStore.beginCancel(SCOPE_A, JOB_ID)!;

    WatchedBackgroundJobsStore.abandonCancel(lease);
    expect(
      WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.cancellation,
    ).toEqual({
      status: "pending",
      awaitingConfirmation: true,
      feedback: undefined,
      attempt: 1,
    });

    const freshRead = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(
      freshRead,
      _makeJob({ status: "running" }),
    );
    expect(
      WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.cancellation.status,
    ).toBe("idle");

    // Abandoning after watch release is a no-op because incarnation changed.
    const lease2 = WatchedBackgroundJobsStore.beginCancel(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.release(SCOPE_A, JOB_ID, "sub-1");
    const versionAfterRelease = WatchedBackgroundJobsStore.getVersion();
    WatchedBackgroundJobsStore.abandonCancel(lease2);
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterRelease);
  });

  it("blocks beginCancel after suspended-to-ready recovery until a fresh active read confirms the new revision", async () => {
    const scope = await _activateWebSession("user-a");
    _startActiveWatch({ scope, subscriber: "sub-1" });
    const snap1 = JobSession.getSnapshot();

    // A normal poll in flight on the same revision still permits cancel.
    WatchedBackgroundJobsStore.beginRead(scope, JOB_ID);
    const sameRevLease = WatchedBackgroundJobsStore.beginCancel(scope, JOB_ID);
    expect(sameRevLease?.revision).toBe(snap1.revision);
    WatchedBackgroundJobsStore.settleCancel(sameRevLease!, "stale");
    const confirmSameRev = WatchedBackgroundJobsStore.beginRead(scope, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(
      confirmSameRev,
      _makeJob({ status: "running" }),
    );

    // Suspend -> ready retains the pre-suspension row without authorizing send.
    JobSession.suspend({ scope, revision: snap1.revision });
    await JobSession.recheck();
    const snap3 = JobSession.getSnapshot();
    expect(snap3.state).toBe("ready");
    expect(snap3.revision).toBeGreaterThan(snap1.revision);
    expect(WatchedBackgroundJobsStore.get(scope, JOB_ID)?.lastRow?.status).toBe(
      "running",
    );
    expect(
      WatchedBackgroundJobsStore.beginCancel(scope, JOB_ID),
    ).toBeUndefined();

    // Pending post-recovery read still blocks cancel until accepted.
    const rev3Read = WatchedBackgroundJobsStore.beginRead(scope, JOB_ID)!;
    expect(
      WatchedBackgroundJobsStore.beginCancel(scope, JOB_ID),
    ).toBeUndefined();

    WatchedBackgroundJobsStore.acceptRead(
      rev3Read,
      _makeJob({ status: "running" }),
    );
    const recoveredCancel = WatchedBackgroundJobsStore.beginCancel(
      scope,
      JOB_ID,
    );
    expect(recoveredCancel?.revision).toBe(snap3.revision);
  });
});
