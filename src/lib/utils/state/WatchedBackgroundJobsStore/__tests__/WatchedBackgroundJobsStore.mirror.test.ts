/**
 * Panel-mirror upserts, owned-entry forget semantics, root dismissal
 * observation, and dismissed-outcome non-recreation tests for
 * `BackgroundJobProgressMirror` and `WatchedBackgroundJobsStore`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { makeProgressCopyFromBackgroundJob } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import {
  activateStoreWebSession,
  makeWatchedJobFixture,
  resetWatchedStoreTestState,
  STORE_TEST_JOB_ID,
  STORE_TEST_SCOPE_A,
  STORE_TEST_SCOPE_B,
} from "./WatchedBackgroundJobsStore.testHelpers";

describe("BackgroundJobProgressMirror and dismissal cleanup", () => {
  beforeEach(() => {
    resetWatchedStoreTestState();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetWatchedStoreTestState();
  });

  it("upserts one local JobId across active-to-terminal updates and omits cancel once ended", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const onCancel = vi.fn();
    const running = makeWatchedJobFixture({
      status: "running",
      progress_current: 2,
      progress_total: 4,
    });
    const succeeded = makeWatchedJobFixture({
      status: "succeeded",
      result: { foundCount: 4, notFoundCount: 0 },
    });

    WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID);
    WatchedBackgroundJobsStore.claim(scopeA, STORE_TEST_JOB_ID, "sub-1");
    const lease1 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease1, running);

    const activeLocalId = BackgroundJobProgressMirror.show({
      scope: scopeA,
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

    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease2, succeeded);

    const endedLocalId = BackgroundJobProgressMirror.show({
      scope: scopeA,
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

  it("removes only its owned panel entry when forget is called", async () => {
    const uploadId = JobProgressStore.startJob("Uploading dataset");
    const running = makeWatchedJobFixture({ status: "running" });

    const scopeA = await activateStoreWebSession("user-a");
    const localA = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    })!;
    const scopeB = await activateStoreWebSession("user-b");
    const localB = BackgroundJobProgressMirror.show({
      scope: scopeB,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    })!;

    BackgroundJobProgressMirror.forget(scopeA, STORE_TEST_JOB_ID);

    expect(JobProgressStore.getJob(localA)).toBeUndefined();
    expect(JobProgressStore.getJob(localB)).toBeDefined();
    expect(JobProgressStore.getJob(uploadId)).toBeDefined();
  });

  it("observes JobProgressStore once per root lifecycle, prunes dismissed local IDs, and never recreates dismissed outcomes", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const subscribeSpy = vi.spyOn(JobProgressStore, "subscribe");
    const detachFirst = WatchedBackgroundJobsStore.observeProgressStore();
    const detachSecond = WatchedBackgroundJobsStore.observeProgressStore();

    expect(subscribeSpy).toHaveBeenCalledTimes(1);

    const uploadId = JobProgressStore.startJob("Uploading dataset");
    const running = makeWatchedJobFixture({ status: "running" });
    const failed = makeWatchedJobFixture({
      status: "failed",
      error_code: "gave_up",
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
    })!;

    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease2, failed);
    BackgroundJobProgressMirror.show({
      scope: scopeA,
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
    expect(
      WatchedBackgroundJobsStore.get(scopeA, STORE_TEST_JOB_ID)?.localId,
    ).toBe(localId);

    // Dismissing the owned entry clears localId and blocks recreation.
    JobProgressStore.finishJob(localId);
    const afterDismiss = WatchedBackgroundJobsStore.get(
      scopeA,
      STORE_TEST_JOB_ID,
    );
    expect(afterDismiss?.localId).toBeUndefined();
    expect(afterDismiss?.dismissed).toBe(true);

    // Locale or observer changes calling show cannot recreate the outcome.
    const recreated = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: failed,
      copy: makeProgressCopyFromBackgroundJob({ job: failed }),
      text: { title: "Buscando ubicaciones", message: "Detenido" },
    });
    expect(recreated).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);

    // Dismiss-then-replay follow is rejected by the scope settlement marker.
    expect(WatchedBackgroundJobsStore.follow(scopeA, STORE_TEST_JOB_ID)).toBe(
      false,
    );

    detachFirst();
    detachSecond();
    subscribeSpy.mockRestore();
  });

  it("rejects stale active show calls once a watch has settled without regressing done or creating phantom entries", async () => {
    const scopeA = await activateStoreWebSession("user-a");
    const running = makeWatchedJobFixture({
      status: "running",
      progress_current: 1,
      progress_total: 4,
    });
    const succeeded = makeWatchedJobFixture({
      status: "succeeded",
      result: { foundCount: 4, notFoundCount: 0 },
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
    })!;

    const lease2 = WatchedBackgroundJobsStore.beginRead(
      scopeA,
      STORE_TEST_JOB_ID,
    )!;
    WatchedBackgroundJobsStore.acceptRead(lease2, succeeded);
    BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: succeeded,
      copy: makeProgressCopyFromBackgroundJob({ job: succeeded }),
      text: { title: "Finding locations", message: "Found 4 of 4 locations" },
    });

    // Stale active show cannot regress the done entry back to determinate.
    const staleResult = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(staleResult).toBeUndefined();
    expect(JobProgressStore.getJob(localId)?.status).toBe("done");

    // After forgetting the done entry, stale active show creates no phantom.
    BackgroundJobProgressMirror.forget(scopeA, STORE_TEST_JOB_ID);
    const phantomResult = BackgroundJobProgressMirror.show({
      scope: scopeA,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(phantomResult).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });

  it("blocks stale-scope mirror show calls once JobSession switches account or signs out", async () => {
    const running = makeWatchedJobFixture({ status: "running" });
    await activateStoreWebSession("user-b");

    WatchedBackgroundJobsStore.clearScope(STORE_TEST_SCOPE_A);
    const staleOnSwitch = BackgroundJobProgressMirror.show({
      scope: STORE_TEST_SCOPE_A,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(staleOnSwitch).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);

    JobSession.observe("SIGNED_OUT", undefined);
    const staleOnSignOut = BackgroundJobProgressMirror.show({
      scope: JobSession.getSnapshot().scope ?? STORE_TEST_SCOPE_B,
      job: running,
      copy: makeProgressCopyFromBackgroundJob({ job: running }),
      text: { title: "Finding locations", message: "Running" },
    });
    expect(staleOnSignOut).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
  });
});
