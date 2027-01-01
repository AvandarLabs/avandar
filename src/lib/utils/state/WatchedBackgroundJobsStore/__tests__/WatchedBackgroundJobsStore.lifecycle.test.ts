/**
 * Terminal settlement, terminal-first-read suppression, retirement, and
 * scope-clearing unit tests for `WatchedBackgroundJobsStore`.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import {
  activateStoreWebSession,
  makeWatchedJobFixture,
  resetWatchedStoreTestState,
  STORE_TEST_JOB_ID,
  STORE_TEST_OTHER_JOB_ID,
} from "./WatchedBackgroundJobsStore.testHelpers";

describe("WatchedBackgroundJobsStore settlement and retirement", () => {
  beforeEach(() => {
    resetWatchedStoreTestState();
  });

  afterEach(() => {
    resetWatchedStoreTestState();
  });

  it("keeps terminal owner, last row, and settlement marker while rejecting late re-follows", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const running = makeWatchedJobFixture({ status: "running" });
    const succeeded = makeWatchedJobFixture({
      status: "succeeded",
      result: { foundCount: 3, notFoundCount: 0 },
    });

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const lease1 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease1, running);

    const localId = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });

    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.acceptRead(lease2, succeeded)).toBe(true);

    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    const settled = WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID);
    expect(settled?.status).toBe("settled");
    expect(settled?.owner).toBe("sub-1");
    expect(settled?.lastRow).toEqual(succeeded);
    expect(settled?.localId).toBe(localId);

    const versionAfterSettle = WatchedBackgroundJobsStore.getVersion();
    expect(WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID)).toBe(
      false,
    );
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterSettle);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
  });

  it("yields a terminal first read to the caller without creating a panel entry", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const succeeded = makeWatchedJobFixture({
      status: "succeeded",
      result: { foundCount: 2, notFoundCount: 0 },
    });

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const lease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.acceptRead(lease, succeeded)).toBe(true);

    const settled = WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID);
    expect(settled?.lastRow).toEqual(succeeded);
    expect(settled?.suppressPanelEntry).toBe(true);
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);

    const createdId = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: succeeded,
      copy: makeProgressCopyFromBackgroundJob({ job: succeeded }),
      text: { title: "Finding locations", message: "Found 2 of 2 locations" },
    });
    expect(createdId).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });

  it("retires missing or denied reads, erases row and panel entry, and blocks recreation", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const running = makeWatchedJobFixture({ status: "running" });

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const lease1 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease1, running);
    const localId = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    })!;

    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(
      WatchedBackgroundJobsStore.acceptRead(lease2, { kind: "denied" }),
    ).toBe(true);

    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(JobProgressStore.getJob(localId)).toBeUndefined();
    expect(WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID)).toBe(
      false,
    );
    expect(
      WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1"),
    ).toBe(false);

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_OTHER_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_OTHER_JOB_ID, "sub-1");
    const otherLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_OTHER_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.acceptRead(otherLease, undefined)).toBe(
      true,
    );
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_OTHER_JOB_ID),
    ).toBeUndefined();
    expect(
      WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_OTHER_JOB_ID),
    ).toBe(false);
  });

  it("clears only the target scope active and terminal entries while preserving other scopes and local uploads", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const uploadId = JobProgressStore.startJob("Uploading dataset");
    const activeA = makeWatchedJobFixture({
      id: STORE_TEST_JOB_ID,
      status: "running",
    });
    const runningOther = makeWatchedJobFixture({
      id: STORE_TEST_OTHER_JOB_ID,
      status: "running",
    });
    const doneA = makeWatchedJobFixture({
      id: STORE_TEST_OTHER_JOB_ID,
      status: "succeeded",
      result: { foundCount: 1, notFoundCount: 0 },
    });
    const activeB = makeWatchedJobFixture({
      id: STORE_TEST_JOB_ID,
      status: "queued",
    });

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_OTHER_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_OTHER_JOB_ID, "sub-a");
    const doneLease1 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_OTHER_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(doneLease1, runningOther);
    const donePanelId = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: runningOther,
      copy: makeProgressCopyFromBackgroundJob({ job: runningOther }),
      text: { title: "Finding locations", message: "Running" },
    })!;
    const doneLease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_OTHER_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(doneLease2, doneA);
    BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: doneA,
      copy: makeProgressCopyFromBackgroundJob({ job: doneA }),
      text: { title: "Finding locations", message: "Found 1 of 1 location" },
    });

    const activeAPanelId = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: activeA,
      copy: makeProgressCopyFromBackgroundJob({ job: activeA }),
      text: { title: "Finding locations", message: "Running" },
    })!;

    const scopeB = await activateStoreWebSession("user-b");
    WatchedBackgroundJobsStore.follow(scopeB, STORE_TEST_JOB_ID);
    const activeBPanelId = BackgroundJobProgressMirror.show({
      scope: scopeB,
      job: activeB,
      copy: makeProgressCopyFromBackgroundJob({ job: activeB }),
      text: { title: "Finding locations", message: "Waiting" },
    })!;

    WatchedBackgroundJobsStore.clearScope(scopeA);

    expect(WatchedBackgroundJobsStore.activeIds(scopeA)).toEqual([]);
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID),
    ).toBeUndefined();
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_OTHER_JOB_ID),
    ).toBeUndefined();
    expect(JobProgressStore.getJob(activeAPanelId)).toBeUndefined();
    expect(JobProgressStore.getJob(donePanelId)).toBeUndefined();
    expect(WatchedBackgroundJobsStore.activeIds(scopeB)).toEqual([
      STORE_TEST_JOB_ID,
    ]);
    expect(JobProgressStore.getJob(activeBPanelId)).toBeDefined();
    expect(JobProgressStore.getJob(uploadId)).toEqual({
      status: "indeterminate",
      label: "Uploading dataset",
      detail: undefined,
    });
  });

  it("re-admits a retired job only for discovery started after its retirement, never a settled one", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const running = makeWatchedJobFixture({ status: "running" });
    const otherRunning = makeWatchedJobFixture({
      id: STORE_TEST_OTHER_JOB_ID,
      status: "running",
    });
    const otherDone = makeWatchedJobFixture({
      id: STORE_TEST_OTHER_JOB_ID,
      status: "succeeded",
      result: { foundCount: 1, notFoundCount: 0 },
    });

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const activeLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(activeLease, running);

    // Settle and dismiss OTHER_JOB_ID so final markers are populated.
    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_OTHER_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_OTHER_JOB_ID, "sub-1");
    const otherRead1 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_OTHER_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(otherRead1, otherRunning);
    const otherPanelId = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: otherRunning,
      copy: makeProgressCopyFromBackgroundJob({ job: otherRunning }),
      text: { title: "Finding locations", message: "Running" },
    })!;
    const otherRead2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_OTHER_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(otherRead2, otherDone);
    JobProgressStore.finishJob(otherPanelId);
    WatchedBackgroundJobsStore.pruneDismissed();

    const seqBefore = WatchedBackgroundJobsStore.getRetirementSequence();
    const deniedLease = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    expect(
      WatchedBackgroundJobsStore.acceptRead(deniedLease, { kind: "denied" }),
    ).toBe(true);
    const seqAfter = WatchedBackgroundJobsStore.getRetirementSequence();
    expect(seqAfter).toBeGreaterThan(seqBefore);

    // Unsequenced and pre-retirement follow calls stay rejected.
    expect(WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID)).toBe(
      false,
    );
    expect(
      WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID, {
        startedAtSequence: seqBefore,
      }),
    ).toBe(false);
    expect(
      WatchedBackgroundJobsStore.getMirrorState(scopeA, STORE_TEST_JOB_ID)
        .retired,
    ).toBe(true);

    // Discovery started at or after retirement re-admits and clears retired.
    expect(
      WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID, {
        startedAtSequence: seqAfter,
      }),
    ).toBe(true);
    expect(
      WatchedBackgroundJobsStore.getMirrorState(scopeA, STORE_TEST_JOB_ID)
        .retired,
    ).toBe(false);

    // Final settled/dismissed markers reject even post-retirement follow calls.
    expect(
      WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_OTHER_JOB_ID, {
        startedAtSequence: seqAfter + 10,
      }),
    ).toBe(false);
    WatchedBackgroundJobsStore.retire(scopeA, STORE_TEST_OTHER_JOB_ID);
    expect(
      WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_OTHER_JOB_ID, {
        startedAtSequence:
          WatchedBackgroundJobsStore.getRetirementSequence() + 10,
      }),
    ).toBe(false);
  });
});
