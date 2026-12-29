/**
 * Ownership, scope isolation, single-subscriber election, handover, and lease
 * fencing unit tests for `WatchedBackgroundJobsStore`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import {
  activateStoreDesktopSession,
  activateStoreWebSession,
  makeWatchedJobFixture,
  resetWatchedStoreTestState,
  STORE_TEST_JOB_ID,
  STORE_TEST_OTHER_JOB_ID,
  STORE_TEST_SCOPE_A,
  STORE_TEST_SCOPE_B,
} from "./WatchedBackgroundJobsStore.testHelpers";

describe("WatchedBackgroundJobsStore ownership and leases", () => {
  beforeEach(() => {
    resetWatchedStoreTestState();
  });

  afterEach(() => {
    resetWatchedStoreTestState();
  });

  it("rejects all mutations and mirror projection while JobSession is uninitialized", () => {
    const running = makeWatchedJobFixture({ status: "running" });

    expect(JobSession.getSnapshot()).toMatchObject({
      state: "checking",
      revision: 0,
    });
    expect(JobSession.getSnapshot().scope).toBeUndefined();

    expect(
      WatchedBackgroundJobsStore.follow(STORE_TEST_SCOPE_A, STORE_TEST_JOB_ID),
    ).toBe(false);
    expect(
      WatchedBackgroundJobsStore.claim(
        STORE_TEST_SCOPE_A,
        STORE_TEST_JOB_ID,
        "sub-1",
      ),
    ).toBe(false);
    expect(
      WatchedBackgroundJobsStore.beginRead(
        STORE_TEST_SCOPE_A,
        STORE_TEST_JOB_ID,
      ),
    ).toBeUndefined();
    expect(
      WatchedBackgroundJobsStore.beginCancel(
        STORE_TEST_SCOPE_A,
        STORE_TEST_JOB_ID,
      ),
    ).toBeUndefined();
    expect(
      BackgroundJobProgressMirror.show({
        scope: STORE_TEST_SCOPE_A,
        job: running,
        copy: makeProgressCopyFromBackgroundJob({ job: running }),
        text: { title: "Finding locations", message: "Running" },
      }),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(0);
    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });

  it("indexes by immutable scope values and deduplicates follow without bumping version", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const mutableScope = { ...scopeA };

    expect(
      WatchedBackgroundJobsStore.follow(mutableScope, STORE_TEST_JOB_ID),
    ).toBe(true);
    mutableScope.userId = "mutated-user";
    mutableScope.generation = 99;

    const versionAfterFollow = WatchedBackgroundJobsStore.getVersion();
    expect(WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID)).toBe(
      false,
    );
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterFollow);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([
      STORE_TEST_JOB_ID,
    ]);
    expect(WatchedBackgroundJobsStore.activeIds(STORE_TEST_SCOPE_B)).toEqual(
      [],
    );

    const desktopScope1 = await activateStoreDesktopSession({
      userId: "user-a",
      mainGeneration: 1,
    });
    expect(
      WatchedBackgroundJobsStore.follow(desktopScope1, STORE_TEST_JOB_ID),
    ).toBe(true);
    const desktopScope2 = await activateStoreDesktopSession({
      userId: "user-a",
      mainGeneration: 2,
    });
    expect(
      WatchedBackgroundJobsStore.follow(desktopScope2, STORE_TEST_OTHER_JOB_ID),
    ).toBe(true);
    expect(WatchedBackgroundJobsStore.activeIds(desktopScope1)).toEqual([
      STORE_TEST_JOB_ID,
    ]);
    expect(WatchedBackgroundJobsStore.activeIds(desktopScope2)).toEqual([
      STORE_TEST_OTHER_JOB_ID,
    ]);
  });

  it("elects one subscriber, hands over without resetting state, and rejects stale leases and releases", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const queued = makeWatchedJobFixture({ status: "queued" });
    const running = makeWatchedJobFixture({
      status: "running",
      progress_current: 2,
      progress_total: 5,
    });

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    expect(
      WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1"),
    ).toBe(true);
    expect(
      WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-2"),
    ).toBe(false);

    const oldLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(oldLease).toMatchObject({
      scope: scopeA,
      remoteId: STORE_TEST_JOB_ID,
      observer: "sub-1",
      readSequence: 1,
    });
    expect(WatchedBackgroundJobsStore.acceptRead(oldLease, running)).toBe(true);

    const localId = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });

    // Handover promotes sub-2, invalidates oldLease, and preserves state.
    WatchedBackgroundJobsStore.release(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const afterHandover = WatchedBackgroundJobsStore.get(
      scopeA,
      STORE_TEST_JOB_ID,
    );
    expect(afterHandover?.owner).toBe("sub-2");
    expect(afterHandover?.lastRow).toEqual(running);
    expect(afterHandover?.localId).toBe(localId);
    expect(afterHandover?.incarnation).toBeGreaterThan(oldLease.incarnation);

    // Stale read callback and duplicate stale release cannot mutate sub-2.
    const versionBeforeStale = WatchedBackgroundJobsStore.getVersion();
    expect(WatchedBackgroundJobsStore.acceptRead(oldLease, queued)).toBe(false);
    WatchedBackgroundJobsStore.release(scopeA, STORE_TEST_JOB_ID, "sub-1");
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionBeforeStale);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.owner,
    ).toBe("sub-2");
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.lastRow,
    ).toEqual(running);
  });

  it("rejects reads superseded by a newer read sequence, session pause, or sign-out before clearScope", async () => {
    const liveScope = await activateStoreWebSession("user-a");
    const readyRevision = JobSession.getSnapshot().revision;

    WatchedBackgroundJobsStore.follow(liveScope, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(liveScope, STORE_TEST_JOB_ID, "sub-1");
    const firstLease = WatchedBackgroundJobsStore.beginRead(
      liveScope,
      STORE_TEST_JOB_ID,
    )!;
    const secondLease = WatchedBackgroundJobsStore.beginRead(
      liveScope,
      STORE_TEST_JOB_ID,
    )!;

    expect(firstLease.revision).toBe(readyRevision);
    expect(secondLease.readSequence).toBe(2);
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        firstLease,
        makeWatchedJobFixture({ status: "queued" }),
      ),
    ).toBe(false);

    JobSession.suspend({ scope: liveScope, revision: readyRevision });
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        secondLease,
        makeWatchedJobFixture({ status: "running" }),
      ),
    ).toBe(false);
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScope, STORE_TEST_JOB_ID),
    ).toBeUndefined();

    // Sign-out also fences live leases synchronously before clearScope runs.
    const freshScope = await activateStoreWebSession("user-b");
    WatchedBackgroundJobsStore.follow(freshScope, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(freshScope, STORE_TEST_JOB_ID, "sub-b");
    const liveLease = WatchedBackgroundJobsStore.beginRead(
      freshScope,
      STORE_TEST_JOB_ID,
    )!;
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        liveLease,
        makeWatchedJobFixture({ status: "queued" }),
      ),
    ).toBe(true);

    JobSession.observe("SIGNED_OUT", undefined);
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        liveLease,
        makeWatchedJobFixture({ status: "running" }),
      ),
    ).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(liveLease, 10_000)).toBe(
      false,
    );
  });

  it("fences stale scopeA reads and wakes on switch to scopeB, beginTransition, and SIGNED_OUT before clearScope", async () => {
    const queued = makeWatchedJobFixture({ status: "queued" });
    const liveScopeA = await activateStoreWebSession("user-a");

    WatchedBackgroundJobsStore.follow(liveScopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(liveScopeA, STORE_TEST_JOB_ID, "sub-a");
    const leaseA = WatchedBackgroundJobsStore.beginRead(
      liveScopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(true);

    // Switch live JobSession to user-b without calling clearScope(liveScopeA).
    await activateStoreWebSession("user-b");
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(leaseA, 10_000)).toBe(false);

    // During beginTransition(), stale scopeA reads and wakes are fenced out.
    JobSession.beginTransition();
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(leaseA, 10_000)).toBe(false);

    // After SIGNED_OUT, stale scopeA still cannot slip through with revision 0.
    JobSession.observe("SIGNED_OUT", undefined);
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(leaseA, 10_000)).toBe(false);
  });

  it("fences late follow and claim against live JobSession while allowing same-owner suspended watches", async () => {
    const liveScopeA = await activateStoreWebSession("user-a");
    const readyRevision = JobSession.getSnapshot().revision;

    // Same-owner suspended still allows follow and claim.
    JobSession.suspend({ scope: liveScopeA, revision: readyRevision });
    expect(
      WatchedBackgroundJobsStore.follow(liveScopeA, STORE_TEST_JOB_ID),
    ).toBe(true);
    expect(
      WatchedBackgroundJobsStore.claim(liveScopeA, STORE_TEST_JOB_ID, "sub-a"),
    ).toBe(true);

    // Switch to user-b and clear scopeA: late scopeA cannot resurrect it.
    await activateStoreWebSession("user-b");
    WatchedBackgroundJobsStore.clearScope(liveScopeA);
    const versionAfterClear = WatchedBackgroundJobsStore.getVersion();

    expect(
      WatchedBackgroundJobsStore.follow(liveScopeA, STORE_TEST_JOB_ID),
    ).toBe(false);
    expect(
      WatchedBackgroundJobsStore.claim(liveScopeA, STORE_TEST_JOB_ID, "sub-a"),
    ).toBe(false);
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterClear);
    expect(WatchedBackgroundJobsStore.activeIds(liveScopeA)).toEqual([]);

    // Transitions and sign-out also reject follow and claim.
    JobSession.beginTransition();
    expect(
      WatchedBackgroundJobsStore.follow(liveScopeA, STORE_TEST_OTHER_JOB_ID),
    ).toBe(false);
    JobSession.observe("SIGNED_OUT", undefined);
    expect(
      WatchedBackgroundJobsStore.follow(
        STORE_TEST_SCOPE_B,
        STORE_TEST_OTHER_JOB_ID,
      ),
    ).toBe(false);
    expect(
      WatchedBackgroundJobsStore.claim(
        STORE_TEST_SCOPE_B,
        STORE_TEST_OTHER_JOB_ID,
        "s",
      ),
    ).toBe(false);
  });
});
