/**
 * Terminal settlement, terminal-first-read suppression, retirement, and
 * scope-clearing unit tests for `WatchedBackgroundJobsStore`.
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

function _makeJob(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture({ id: JOB_ID, ...overrides }),
  );
}

describe("WatchedBackgroundJobsStore settlement and retirement", () => {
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

  it("keeps terminal owner, last row, and settlement marker while rejecting late re-follows", () => {
    const running = _makeJob({ status: "running" });
    const succeeded = _makeJob({
      status: "succeeded",
      result: { foundCount: 3, notFoundCount: 0 },
    });

    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1");
    const lease1 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease1, running);

    const localId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });

    const lease2 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    expect(WatchedBackgroundJobsStore.acceptRead(lease2, succeeded)).toBe(true);

    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_A)).toEqual([]);
    const settled = WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID);
    expect(settled?.status).toBe("settled");
    expect(settled?.owner).toBe("sub-1");
    expect(settled?.lastRow).toEqual(succeeded);
    expect(settled?.localId).toBe(localId);

    const versionAfterSettle = WatchedBackgroundJobsStore.getVersion();
    expect(WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID)).toBe(false);
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterSettle);
    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_A)).toEqual([]);
  });

  it("yields a terminal first read to the caller without creating a panel entry", () => {
    const succeeded = _makeJob({
      status: "succeeded",
      result: { foundCount: 2, notFoundCount: 0 },
    });

    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1");
    const lease = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    expect(WatchedBackgroundJobsStore.acceptRead(lease, succeeded)).toBe(true);

    const settled = WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID);
    expect(settled?.lastRow).toEqual(succeeded);
    expect(settled?.suppressPanelEntry).toBe(true);
    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_A)).toEqual([]);

    const createdId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: succeeded,
      copy: makeProgressCopyFromBackgroundJob({ job: succeeded }),
      text: { title: "Finding locations", message: "Found 2 of 2 locations" },
    });
    expect(createdId).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });

  it("retires missing or denied reads, erases row and panel entry, and blocks recreation", () => {
    const running = _makeJob({ status: "running" });

    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1");
    const lease1 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease1, running);
    const localId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    })!;

    const lease2 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    expect(
      WatchedBackgroundJobsStore.acceptRead(lease2, { kind: "denied" }),
    ).toBe(true);

    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)).toBeUndefined();
    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_A)).toEqual([]);
    expect(JobProgressStore.getJob(localId)).toBeUndefined();
    expect(WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID)).toBe(false);
    expect(WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1")).toBe(
      false,
    );

    WatchedBackgroundJobsStore.follow(SCOPE_A, OTHER_JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, OTHER_JOB_ID, "sub-1");
    const otherLease = WatchedBackgroundJobsStore.beginRead(
      SCOPE_A,
      OTHER_JOB_ID,
    )!;
    expect(WatchedBackgroundJobsStore.acceptRead(otherLease, undefined)).toBe(
      true,
    );
    expect(
      WatchedBackgroundJobsStore.get(SCOPE_A, OTHER_JOB_ID),
    ).toBeUndefined();
    expect(WatchedBackgroundJobsStore.follow(SCOPE_A, OTHER_JOB_ID)).toBe(
      false,
    );
  });

  it("clears only the target scope active and terminal entries while preserving other scopes and local uploads", () => {
    const uploadId = JobProgressStore.startJob("Uploading dataset");
    const activeA = _makeJob({ id: JOB_ID, status: "running" });
    const runningOther = _makeJob({ id: OTHER_JOB_ID, status: "running" });
    const doneA = _makeJob({
      id: OTHER_JOB_ID,
      status: "succeeded",
      result: { foundCount: 1, notFoundCount: 0 },
    });
    const activeB = _makeJob({ id: JOB_ID, status: "queued" });

    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    WatchedBackgroundJobsStore.follow(SCOPE_A, OTHER_JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, OTHER_JOB_ID, "sub-a");
    const doneLease1 = WatchedBackgroundJobsStore.beginRead(
      SCOPE_A,
      OTHER_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(doneLease1, runningOther);
    const donePanelId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: runningOther,
      copy: makeProgressCopyFromBackgroundJob({ job: runningOther }),
      text: { title: "Finding locations", message: "Running" },
    })!;
    const doneLease2 = WatchedBackgroundJobsStore.beginRead(
      SCOPE_A,
      OTHER_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(doneLease2, doneA);
    BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: doneA,
      copy: makeProgressCopyFromBackgroundJob({ job: doneA }),
      text: { title: "Finding locations", message: "Found 1 of 1 location" },
    });

    const activeAPanelId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: activeA,
      copy: makeProgressCopyFromBackgroundJob({ job: activeA }),
      text: { title: "Finding locations", message: "Running" },
    })!;

    WatchedBackgroundJobsStore.follow(SCOPE_B, JOB_ID);
    const activeBPanelId = BackgroundJobProgressMirror.show({
      scope: SCOPE_B,
      job: activeB,
      copy: makeProgressCopyFromBackgroundJob({ job: activeB }),
      text: { title: "Finding locations", message: "Waiting" },
    })!;

    WatchedBackgroundJobsStore.clearScope(SCOPE_A);

    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_A)).toEqual([]);
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)).toBeUndefined();
    expect(
      WatchedBackgroundJobsStore.get(SCOPE_A, OTHER_JOB_ID),
    ).toBeUndefined();
    expect(JobProgressStore.getJob(activeAPanelId)).toBeUndefined();
    expect(JobProgressStore.getJob(donePanelId)).toBeUndefined();
    expect(WatchedBackgroundJobsStore.activeIds(SCOPE_B)).toEqual([JOB_ID]);
    expect(JobProgressStore.getJob(activeBPanelId)).toBeDefined();
    expect(JobProgressStore.getJob(uploadId)).toEqual({
      status: "indeterminate",
      label: "Uploading dataset",
      detail: undefined,
    });
  });
});
