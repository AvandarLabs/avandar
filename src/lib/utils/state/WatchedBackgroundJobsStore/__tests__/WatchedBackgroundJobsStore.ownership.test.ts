/**
 * Ownership, scope isolation, single-subscriber election, handover, and lease
 * fencing unit tests for `WatchedBackgroundJobsStore`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

const JOB_ID = "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
const OTHER_JOB_ID = "44444444-4444-4444-8444-444444444444" as BackgroundJob.Id;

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
const DESKTOP_SCOPE_1: JobScope = {
  platform: "desktop",
  userId: "user-a",
  generation: 1,
  mainGeneration: 1,
};
const DESKTOP_SCOPE_2: JobScope = {
  platform: "desktop",
  userId: "user-a",
  generation: 1,
  mainGeneration: 2,
};

function _makeJob(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture({ id: JOB_ID, ...overrides }),
  );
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
  });
  JobSession.observe("INITIAL_SESSION", userId);
  await JobSession.recheck();
  return JobSession.getSnapshot().scope!;
}

describe("WatchedBackgroundJobsStore ownership and leases", () => {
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

  it("indexes by immutable scope values and deduplicates follow without bumping version", () => {
    const mutableScope = {
      platform: "web" as const,
      userId: "user-a",
      generation: 1,
    };

    expect(WatchedBackgroundJobsStore.follow(mutableScope, JOB_ID)).toBe(true);
    mutableScope.userId = "mutated-user";
    mutableScope.generation = 99;

    const versionAfterFollow = WatchedBackgroundJobsStore.getVersion();
    expect(WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID)).toBe(false);
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterFollow);
    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_A)).toEqual([JOB_ID]);
    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_B)).toEqual([]);

    WatchedBackgroundJobsStore.follow(DESKTOP_SCOPE_1, JOB_ID);
    WatchedBackgroundJobsStore.follow(DESKTOP_SCOPE_2, OTHER_JOB_ID);
    expect(WatchedBackgroundJobsStore.activeIds(DESKTOP_SCOPE_1)).toEqual([
      JOB_ID,
    ]);
    expect(WatchedBackgroundJobsStore.activeIds(DESKTOP_SCOPE_2)).toEqual([
      OTHER_JOB_ID,
    ]);
  });

  it("elects one subscriber, hands over without resetting state, and rejects stale leases and releases", () => {
    const queued = _makeJob({ status: "queued" });
    const running = _makeJob({
      status: "running",
      progress_current: 2,
      progress_total: 5,
    });

    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    expect(WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1")).toBe(
      true,
    );
    expect(WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-2")).toBe(
      false,
    );

    const oldLease = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    expect(oldLease).toMatchObject({
      scope: SCOPE_A,
      remoteId: JOB_ID,
      observer: "sub-1",
      readSequence: 1,
    });
    expect(WatchedBackgroundJobsStore.acceptRead(oldLease, running)).toBe(true);

    const localId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });

    // Handover promotes sub-2, invalidates oldLease, and preserves state.
    WatchedBackgroundJobsStore.release(SCOPE_A, JOB_ID, "sub-1");
    const afterHandover = WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID);
    expect(afterHandover?.owner).toBe("sub-2");
    expect(afterHandover?.lastRow).toEqual(running);
    expect(afterHandover?.localId).toBe(localId);
    expect(afterHandover?.incarnation).toBeGreaterThan(oldLease.incarnation);

    // Stale read callback and duplicate stale release cannot mutate sub-2.
    const versionBeforeStale = WatchedBackgroundJobsStore.getVersion();
    expect(WatchedBackgroundJobsStore.acceptRead(oldLease, queued)).toBe(false);
    WatchedBackgroundJobsStore.release(SCOPE_A, JOB_ID, "sub-1");
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionBeforeStale);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.owner).toBe(
      "sub-2",
    );
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.lastRow).toEqual(
      running,
    );
  });

  it("rejects reads superseded by a newer read sequence, session pause, or sign-out before clearScope", async () => {
    const liveScope = await _activateWebSession("user-a");
    const readyRevision = JobSession.getSnapshot().revision;

    WatchedBackgroundJobsStore.follow(liveScope, JOB_ID);
    WatchedBackgroundJobsStore.claim(liveScope, JOB_ID, "sub-1");
    const firstLease = WatchedBackgroundJobsStore.beginRead(liveScope, JOB_ID)!;
    const secondLease = WatchedBackgroundJobsStore.beginRead(
      liveScope,
      JOB_ID,
    )!;

    expect(firstLease.revision).toBe(readyRevision);
    expect(secondLease.readSequence).toBe(2);
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        firstLease,
        _makeJob({ status: "queued" }),
      ),
    ).toBe(false);

    JobSession.suspend({ scope: liveScope, revision: readyRevision });
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        secondLease,
        _makeJob({ status: "running" }),
      ),
    ).toBe(false);
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScope, JOB_ID),
    ).toBeUndefined();

    // Sign-out also fences live leases synchronously before clearScope runs.
    const freshScope = await _activateWebSession("user-b");
    WatchedBackgroundJobsStore.follow(freshScope, JOB_ID);
    WatchedBackgroundJobsStore.claim(freshScope, JOB_ID, "sub-b");
    const liveLease = WatchedBackgroundJobsStore.beginRead(freshScope, JOB_ID)!;
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        liveLease,
        _makeJob({ status: "queued" }),
      ),
    ).toBe(true);

    JobSession.observe("SIGNED_OUT", undefined);
    expect(
      WatchedBackgroundJobsStore.acceptRead(
        liveLease,
        _makeJob({ status: "running" }),
      ),
    ).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(liveLease, 10_000)).toBe(
      false,
    );
  });

  it("fences stale scopeA reads and wakes on switch to scopeB, beginTransition, and SIGNED_OUT before clearScope", async () => {
    const queued = _makeJob({ status: "queued" });
    const liveScopeA = await _activateWebSession("user-a");

    WatchedBackgroundJobsStore.follow(liveScopeA, JOB_ID);
    WatchedBackgroundJobsStore.claim(liveScopeA, JOB_ID, "sub-a");
    const leaseA = WatchedBackgroundJobsStore.beginRead(liveScopeA, JOB_ID)!;
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(true);

    // Switch live JobSession to user-b without calling clearScope(liveScopeA).
    await _activateWebSession("user-b");
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScopeA, JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(leaseA, 10_000)).toBe(false);

    // During beginTransition(), stale scopeA reads and wakes are fenced out.
    JobSession.beginTransition();
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScopeA, JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(leaseA, 10_000)).toBe(false);

    // After SIGNED_OUT, stale scopeA still cannot slip through with revision 0.
    JobSession.observe("SIGNED_OUT", undefined);
    expect(
      WatchedBackgroundJobsStore.beginRead(liveScopeA, JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.acceptRead(leaseA, queued)).toBe(false);
    expect(WatchedBackgroundJobsStore.reserveWake(leaseA, 10_000)).toBe(false);
  });

  it("fences late follow and claim against live JobSession while allowing same-owner suspended watches", async () => {
    const liveScopeA = await _activateWebSession("user-a");
    const readyRevision = JobSession.getSnapshot().revision;

    // Same-owner suspended still allows follow and claim.
    JobSession.suspend({ scope: liveScopeA, revision: readyRevision });
    expect(WatchedBackgroundJobsStore.follow(liveScopeA, JOB_ID)).toBe(true);
    expect(WatchedBackgroundJobsStore.claim(liveScopeA, JOB_ID, "sub-a")).toBe(
      true,
    );

    // Switch to user-b and clear scopeA: late scopeA cannot resurrect it.
    await _activateWebSession("user-b");
    WatchedBackgroundJobsStore.clearScope(liveScopeA);
    const versionAfterClear = WatchedBackgroundJobsStore.getVersion();

    expect(WatchedBackgroundJobsStore.follow(liveScopeA, JOB_ID)).toBe(false);
    expect(WatchedBackgroundJobsStore.claim(liveScopeA, JOB_ID, "sub-a")).toBe(
      false,
    );
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterClear);
    expect(WatchedBackgroundJobsStore.activeIds(liveScopeA)).toEqual([]);

    // Transitions and sign-out also reject follow and claim.
    JobSession.beginTransition();
    expect(WatchedBackgroundJobsStore.follow(liveScopeA, OTHER_JOB_ID)).toBe(
      false,
    );
    JobSession.observe("SIGNED_OUT", undefined);
    expect(WatchedBackgroundJobsStore.follow(SCOPE_B, OTHER_JOB_ID)).toBe(
      false,
    );
    expect(WatchedBackgroundJobsStore.claim(SCOPE_B, OTHER_JOB_ID, "s")).toBe(
      false,
    );
  });
});
