/**
 * Panel-mirror upserts, owned-entry forget semantics, root dismissal
 * observation, and dismissed-outcome non-recreation tests for
 * `BackgroundJobProgressMirror` and `WatchedBackgroundJobsStore`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

describe("BackgroundJobProgressMirror and dismissal cleanup", () => {
  beforeEach(() => {
    WatchedBackgroundJobsStore.__resetForTests();
    JobSession.__resetForTests();
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WatchedBackgroundJobsStore.__resetForTests();
    JobSession.__resetForTests();
    JobProgressStore.getAllJobs().forEach(({ id }) => {
      JobProgressStore.finishJob(id);
    });
  });

  it("upserts one local JobId across active-to-terminal updates and omits cancel once ended", () => {
    const onCancel = vi.fn();
    const running = _makeJob({
      status: "running",
      progress_current: 2,
      progress_total: 4,
    });
    const succeeded = _makeJob({
      status: "succeeded",
      result: { foundCount: 4, notFoundCount: 0 },
    });

    WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID);
    WatchedBackgroundJobsStore.claim(SCOPE_A, JOB_ID, "sub-1");
    const lease1 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease1, running);

    const activeLocalId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
      onCancel,
    })!;

    expect(JobProgressStore.getJob(activeLocalId)).toMatchObject({
      status: "determinate",
      current: 2,
      total: 4,
      onCancel,
    });

    const lease2 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease2, succeeded);

    const endedLocalId = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: succeeded,
      copy: makeProgressCopyFromBackgroundJob({ job: succeeded }),
      text: { title: "Finding locations", message: "Found 4 of 4 locations" },
      onCancel,
    });

    expect(endedLocalId).toBe(activeLocalId);
    const endedEntry = JobProgressStore.getJob(activeLocalId)!;
    expect(endedEntry.status).toBe("done");
    expect("onCancel" in endedEntry).toBe(false);
  });

  it("removes only its owned panel entry when forget is called", () => {
    const uploadId = JobProgressStore.startJob("Uploading dataset");
    const running = _makeJob({ status: "running" });

    const localA = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    })!;
    const localB = BackgroundJobProgressMirror.show({
      scope: SCOPE_B,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    })!;

    BackgroundJobProgressMirror.forget(SCOPE_A, JOB_ID);

    expect(JobProgressStore.getJob(localA)).toBeUndefined();
    expect(JobProgressStore.getJob(localB)).toBeDefined();
    expect(JobProgressStore.getJob(uploadId)).toBeDefined();
  });

  it("observes JobProgressStore once per root lifecycle, prunes dismissed local IDs, and never recreates dismissed outcomes", () => {
    const subscribeSpy = vi.spyOn(JobProgressStore, "subscribe");
    const detachFirst = WatchedBackgroundJobsStore.observeProgressStore();
    const detachSecond = WatchedBackgroundJobsStore.observeProgressStore();

    expect(subscribeSpy).toHaveBeenCalledTimes(1);

    const uploadId = JobProgressStore.startJob("Uploading dataset");
    const running = _makeJob({ status: "running" });
    const failed = _makeJob({ status: "failed", error_code: "gave_up" });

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
    WatchedBackgroundJobsStore.acceptRead(lease2, failed);
    BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: failed,
      copy: makeProgressCopyFromBackgroundJob({ job: failed }),
      text: { title: "Finding locations", message: "Stopped" },
    });

    // Unrelated local job finish does not prune owned IDs or bump version.
    const versionBeforeUploadFinish = WatchedBackgroundJobsStore.getVersion();
    JobProgressStore.finishJob(uploadId);
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(
      versionBeforeUploadFinish,
    );
    expect(WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID)?.localId).toBe(
      localId,
    );

    // Dismissing the owned entry clears localId and blocks recreation.
    JobProgressStore.finishJob(localId);
    const afterDismiss = WatchedBackgroundJobsStore.get(SCOPE_A, JOB_ID);
    expect(afterDismiss?.localId).toBeUndefined();
    expect(afterDismiss?.dismissed).toBe(true);

    // Locale or observer changes calling show cannot recreate the outcome.
    const recreated = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: failed,
      copy: makeProgressCopyFromBackgroundJob({ job: failed }),
      text: { title: "Buscando ubicaciones", message: "Detenido" },
    });
    expect(recreated).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);

    // Dismiss-then-replay follow is rejected by the scope settlement marker.
    expect(WatchedBackgroundJobsStore.follow(SCOPE_A, JOB_ID)).toBe(false);

    detachFirst();
    detachSecond();
    subscribeSpy.mockRestore();
  });

  it("rejects stale active show calls once a watch has settled without regressing done or creating phantom entries", () => {
    const running = _makeJob({
      status: "running",
      progress_current: 1,
      progress_total: 4,
    });
    const succeeded = _makeJob({
      status: "succeeded",
      result: { foundCount: 4, notFoundCount: 0 },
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
    })!;

    const lease2 = WatchedBackgroundJobsStore.beginRead(SCOPE_A, JOB_ID)!;
    WatchedBackgroundJobsStore.acceptRead(lease2, succeeded);
    BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: succeeded,
      copy: makeProgressCopyFromBackgroundJob({ job: succeeded }),
      text: { title: "Finding locations", message: "Found 4 of 4 locations" },
    });

    // Stale active show cannot regress the done entry back to determinate.
    const staleResult = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(staleResult).toBeUndefined();
    expect(JobProgressStore.getJob(localId)?.status).toBe("done");

    // After forgetting the done entry, stale active show creates no phantom.
    BackgroundJobProgressMirror.forget(SCOPE_A, JOB_ID);
    const phantomResult = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(phantomResult).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });

  it("blocks stale-scope mirror show calls once JobSession switches account or signs out", async () => {
    const running = _makeJob({ status: "running" });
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
        return { kind: "session", userId: "user-b", expiresAt: 70_000 };
      },
    });
    JobSession.observe("SIGNED_IN", "user-b");
    await JobSession.recheck();

    WatchedBackgroundJobsStore.clearScope(SCOPE_A);
    const staleOnSwitch = BackgroundJobProgressMirror.show({
      scope: SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(staleOnSwitch).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);

    JobSession.observe("SIGNED_OUT", undefined);
    const staleOnSignOut = BackgroundJobProgressMirror.show({
      scope: JobSession.getSnapshot().scope ?? SCOPE_B,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(staleOnSignOut).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });
});
