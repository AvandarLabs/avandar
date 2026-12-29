/**
 * Cancellation lease reservation, incarnation/revision/attempt fencing, read
 * sequence invalidation, refusal/transient confirmation, and handover orphan
 * settlement unit tests for `WatchedBackgroundJobsStore`.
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

function _startActiveWatch(options: {
  scope: JobScope;
  subscriber: string;
  job?: BackgroundJob.T;
}): WatchedJobLease {
  const job = options.job ?? makeWatchedJobFixture({ status: "running" });
  WatchedBackgroundJobsStore.follow(options.scope, job.id);
  WatchedBackgroundJobsStore.claim(options.scope, job.id, options.subscriber);
  const lease = WatchedBackgroundJobsStore.beginRead(options.scope, job.id)!;
  WatchedBackgroundJobsStore.acceptRead(lease, job);
  return lease;
}

describe("WatchedBackgroundJobsStore cancellation leases", () => {
  beforeEach(() => {
    resetWatchedStoreTestState();
  });

  afterEach(() => {
    resetWatchedStoreTestState();
  });

  it("reserves one cancel lease at a time and requires a confirmed active row", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1");
    expect(
      WatchedBackgroundJobsStore.beginCancel(scopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();

    const readLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(
      readLease,
      makeWatchedJobFixture({ status: "running" }),
    );

    const cancelLease = WatchedBackgroundJobsStore.beginCancel(
      scopeA,
      STORE_TEST_JOB_ID,
    );
    expect(cancelLease).toMatchObject({
      scope: scopeA,
      remoteId: STORE_TEST_JOB_ID,
      attempt: 1,
    });
    expect(
      WatchedBackgroundJobsStore.beginCancel(scopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.cancellation
        .status,
    ).toBe("pending");
  });

  it("invalidates prior read sequence on settleCancel so delayed pre-cancel reads are rejected", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    _startActiveWatch({ scope: scopeA, subscriber: "sub-1" });
    const preCancelPoll = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    const cancelLease = WatchedBackgroundJobsStore.beginCancel(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;

    WatchedBackgroundJobsStore.settleCancel(cancelLease, "accepted");
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        preCancelPoll,
        makeWatchedJobFixture({ status: "running", progress_current: 5 }),
      ),
    ).toBe(false);

    const freshRead = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(freshRead.readSequence).toBeGreaterThan(preCancelPoll.readSequence);
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        freshRead,
        makeWatchedJobFixture({ status: "cancelled" }),
      ),
    ).toBe(true);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.status,
    ).toBe("settled");
  });

  it("holds refusal feedback until fresh active confirmation and blocks premature retry", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    _startActiveWatch({ scope: scopeA, subscriber: "sub-1" });
    const cancelLease = WatchedBackgroundJobsStore.beginCancel(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;

    WatchedBackgroundJobsStore.settleCancel(cancelLease, "refused");
    const awaiting = WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID);
    expect(awaiting?.cancellation).toEqual({
      status: "idle",
      awaitingConfirmation: true,
      feedback: undefined,
      attempt: 1,
    });
    expect(
      WatchedBackgroundJobsStore.beginCancel(scopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();

    const freshRead = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        freshRead,
        makeWatchedJobFixture({ status: "running" }),
      ),
    ).toBe(true);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.cancellation,
    ).toEqual({
      status: "idle",
      awaitingConfirmation: false,
      feedback: "refused",
      attempt: 1,
    });
    const retryLease = WatchedBackgroundJobsStore.beginCancel(
      scopeA,
      STORE_TEST_JOB_ID,
    );
    expect(retryLease?.attempt).toBe(2);
  });

  it("fences superseded cancel leases across handover, newer attempt, and session revision", async () => {
    const scope = await activateStoreWebSession("user-a");
    _startActiveWatch({ scope, subscriber: "sub-1" });
    WatchedBackgroundJobsStore.claim(scope, STORE_TEST_JOB_ID, "sub-2");
    const oldCancel = WatchedBackgroundJobsStore.beginCancel(
      scope,
      STORE_TEST_JOB_ID,
    )!;

    // Handover bumps incarnation so oldCancel cannot settle or mutate.
    WatchedBackgroundJobsStore.release(scope, STORE_TEST_JOB_ID, "sub-1");
    const versionAfterRelease = WatchedBackgroundJobsStore.getVersion();
    WatchedBackgroundJobsStore.settleCancel(oldCancel, "refused");
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterRelease);
    expect(
      WatchedBackgroundJobsStore.get(scope, STORE_TEST_JOB_ID)?.cancellation
        .status,
    ).toBe("pending");

    // Next owner's fresh active read settles orphaned pending state.
    const handoverRead = WatchedBackgroundJobsStore.beginRead(
      scope,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(
      handoverRead,
      makeWatchedJobFixture({ status: "running" }),
    );
    expect(
      WatchedBackgroundJobsStore.get(scope, STORE_TEST_JOB_ID)?.cancellation
        .status,
    ).toBe("idle");

    // Newer attempt cannot be disturbed by oldCancel.
    const secondCancel = WatchedBackgroundJobsStore.beginCancel(
      scope,
      STORE_TEST_JOB_ID,
    )!;
    expect(secondCancel.attempt).toBe(2);
    WatchedBackgroundJobsStore.settleCancel(oldCancel, "transient");
    expect(
      WatchedBackgroundJobsStore.get(scope, STORE_TEST_JOB_ID)?.cancellation
        .status,
    ).toBe("pending");

    // Session suspension fences secondCancel. Reconnect read settles it.
    JobSession.suspend(secondCancel);
    const versionWhileSuspended = WatchedBackgroundJobsStore.getVersion();
    WatchedBackgroundJobsStore.settleCancel(secondCancel, "accepted");
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionWhileSuspended);

    await JobSession.recheck();
    const afterReconnectRead = WatchedBackgroundJobsStore.beginRead(
      scope,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(
      afterReconnectRead,
      makeWatchedJobFixture({ status: "running" }),
    );
    expect(
      WatchedBackgroundJobsStore.get(scope, STORE_TEST_JOB_ID)?.cancellation
        .status,
    ).toBe("idle");
  });

  it("orphans an abandoned in-flight cancel for fresh read settlement and no-ops after handover", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    _startActiveWatch({ scope: scopeA, subscriber: "sub-1" });
    const lease = WatchedBackgroundJobsStore.beginCancel(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;

    WatchedBackgroundJobsStore.abandonCancel(lease);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.cancellation,
    ).toEqual({
      status: "pending",
      awaitingConfirmation: true,
      feedback: undefined,
      attempt: 1,
    });

    const freshRead = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(
      freshRead,
      makeWatchedJobFixture({ status: "running" }),
    );
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.cancellation
        .status,
    ).toBe("idle");

    // Abandoning after watch release is a no-op because incarnation changed.
    const lease2 = WatchedBackgroundJobsStore.beginCancel(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.release(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const versionAfterRelease = WatchedBackgroundJobsStore.getVersion();
    WatchedBackgroundJobsStore.abandonCancel(lease2);
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterRelease);
  });

  it("blocks beginCancel after suspended-to-ready recovery until a fresh active read confirms the new revision", async () => {
    const scope = await activateStoreWebSession("user-a");
    _startActiveWatch({ scope, subscriber: "sub-1" });
    const snap1 = JobSession.getSnapshot();

    // A normal poll in flight on the same revision still permits cancel.
    WatchedBackgroundJobsStore.beginRead(scope, STORE_TEST_JOB_ID);
    const sameRevLease = WatchedBackgroundJobsStore.beginCancel(
      scope,
      STORE_TEST_JOB_ID,
    );
    expect(sameRevLease?.revision).toBe(snap1.revision);
    WatchedBackgroundJobsStore.settleCancel(sameRevLease!, "stale");
    const confirmSameRev = WatchedBackgroundJobsStore.beginRead(
      scope,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(
      confirmSameRev,
      makeWatchedJobFixture({ status: "running" }),
    );

    // Suspend -> ready retains the pre-suspension row without authorizing send.
    JobSession.suspend({ scope, revision: snap1.revision });
    await JobSession.recheck();
    const snap3 = JobSession.getSnapshot();
    expect(snap3.state).toBe("ready");
    expect(snap3.revision).toBeGreaterThan(snap1.revision);
    expect(
      WatchedBackgroundJobsStore.get(scope, STORE_TEST_JOB_ID)?.lastRow?.status,
    ).toBe("running");
    expect(
      WatchedBackgroundJobsStore.beginCancel(scope, STORE_TEST_JOB_ID),
    ).toBeUndefined();

    // Pending post-recovery read still blocks cancel until accepted.
    const rev3Read = WatchedBackgroundJobsStore.beginRead(
      scope,
      STORE_TEST_JOB_ID,
    )!;
    expect(
      WatchedBackgroundJobsStore.beginCancel(scope, STORE_TEST_JOB_ID),
    ).toBeUndefined();

    WatchedBackgroundJobsStore.acceptRead(
      rev3Read,
      makeWatchedJobFixture({ status: "running" }),
    );
    const recoveredCancel = WatchedBackgroundJobsStore.beginCancel(
      scope,
      STORE_TEST_JOB_ID,
    );
    expect(recoveredCancel?.revision).toBe(snap3.revision);
  });
});
