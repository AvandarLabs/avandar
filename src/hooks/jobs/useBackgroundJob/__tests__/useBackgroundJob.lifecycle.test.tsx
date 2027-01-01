/**
 * Transient retry, confirmed absence, external retirement abort, direct
 * `useBackgroundJobRead` handover, canonical scope stability, and deferred
 * post-switch fencing tests for `useBackgroundJob`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase read");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { useBackgroundJobRead } from "@/hooks/jobs/useBackgroundJob/useBackgroundJobRead";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  advanceTimers,
  createJobTestContext,
  DATASET_A_ID,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  makeJobModel,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  rowsReply,
  settleDeferred,
  setupDatasetInvalidationTracking,
  USER_A_ID,
  USER_B_ID,
} from "./useBackgroundJob.fixtures";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

describe("useBackgroundJob lifecycle aborts and transient recovery", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    resetAllJobTestSingletons();
  });
  afterEach(() => {
    resetAllJobTestSingletons();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("retries transient reads and skips invalidation on empty", async () => {
    const runningRow = makeRunningRow({
      progress_current: 3,
      progress_total: 6,
    });
    const running = makeJobModel(runningRow);
    const deferredPoll = makeDeferred<JobReply>();
    let phase: "http500" | "running" | "malformed" | "deferred" | "empty" =
      "http500";
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: () => {
        if (phase === "http500") {
          return { kind: "failure", reason: "http", status: 500, data: null };
        }
        if (phase === "malformed") {
          return rowsReply(makeJobRow({ progress_current: -1 }));
        }
        if (phase === "deferred") {
          return deferredPoll.promise;
        }
        return phase === "empty"
          ? { kind: "rows", rows: [] }
          : rowsReply(runningRow);
      },
    });
    const { invalidated } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const { result: hook, unmount } = mountJob(JOB_1_ID);

    await advanceTimers(0);
    expect(hook.current).toEqual({ job: undefined, isActive: false });
    phase = "running";
    await advanceTimers(2_000);
    expect(hook.current).toEqual({ job: running, isActive: true });

    phase = "malformed";
    await advanceTimers(2_000);
    expect(hook.current).toEqual({ job: running, isActive: true });
    const feedback = () => {
      return JobProgressStore.getAllJobs()[0]?.entry.background?.feedback;
    };
    expect(feedback()).toBe("refresh");
    expect(harness.wakeTimes).toEqual([]);

    phase = "deferred";
    await advanceTimers(2_000);
    const pendingReads = harness.getById.mock.calls.length;
    await advanceTimers(4_000);
    expect(harness.getById).toHaveBeenCalledTimes(pendingReads);
    await settleDeferred(deferredPoll, rowsReply(runningRow));
    expect(feedback()).toBeUndefined();

    phase = "empty";
    await advanceTimers(2_000);
    const readsAtAbsence = harness.getById.mock.calls.length;
    expect(hook.current).toEqual({ job: undefined, isActive: false });
    const key = BackgroundJobKeys.byId(scope, JOB_1_ID);
    expect(queryClient.getQueryData(key)).toMatchObject({
      kind: "confirmed",
      row: undefined,
    });
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    expect(invalidated).toEqual([]);
    await advanceTimers(60_000);
    expect(harness.getById).toHaveBeenCalledTimes(readsAtAbsence);
    expect(onError).not.toHaveBeenCalled();
    unmount();
  });

  it("aborts in-flight reads on external retirement", async () => {
    const pending = makeDeferred<JobReply>();
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: () => {
        return pending.promise;
      },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const { unmount } = mountJob(JOB_1_ID);

    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(false);
    act(() => {
      WatchedBackgroundJobsStore.retire(scope, JOB_1_ID);
    });
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(true);

    await settleDeferred(
      pending,
      rowsReply(makeJobRow({ status: "succeeded" })),
    );
    expect(
      queryClient.getQueryData(BackgroundJobKeys.byId(scope, JOB_1_ID)),
    ).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    unmount();
  });

  it("aborts on direct handover and ignores cloned scopes", async () => {
    const pending = makeDeferred<JobReply>();
    let callNum = 0;
    const { onError, harness, wrapper } = createJobTestContext({
      initialById: () => {
        callNum += 1;
        return callNum === 1
          ? pending.promise
          : rowsReply(
              makeRunningRow({ progress_current: 8, progress_total: 10 }),
            );
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    WatchedBackgroundJobsStore.follow(scope, JOB_1_ID);
    WatchedBackgroundJobsStore.claim(scope, JOB_1_ID, "owner");
    WatchedBackgroundJobsStore.claim(scope, JOB_1_ID, "standby");

    const ownerHook = renderHook(
      (props: { scope: JobScope }) => {
        return useBackgroundJobRead(props.scope, JOB_1_ID, "owner");
      },
      { wrapper, initialProps: { scope } },
    );
    const standbyHook = renderHook(
      () => {
        return useBackgroundJobRead(scope, JOB_1_ID, "standby");
      },
      { wrapper },
    );

    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(false);
    ownerHook.rerender({ scope: { ...scope } });
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(false);
    expect(harness.getById).toHaveBeenCalledTimes(1);

    act(() => {
      WatchedBackgroundJobsStore.release(scope, JOB_1_ID, "owner");
    });
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(true);
    expect(harness.getById).toHaveBeenCalledTimes(2);
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.lastRow?.progressCurrent,
    ).toBe(8);

    await settleDeferred(
      pending,
      rowsReply(makeJobRow({ status: "succeeded" })),
    );
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.lastRow?.progressCurrent,
    ).toBe(8);
    expect(onError).not.toHaveBeenCalled();
    ownerHook.unmount();
    standbyHook.unmount();
  });

  it("preserves confirmed cache data on unadmitted reads", async () => {
    const runningRow = makeRunningRow({ progress_current: 4 });
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      initialById: () => {
        return rowsReply(runningRow);
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    const key = BackgroundJobKeys.byId(scope, JOB_1_ID);
    const confirmed = queryClient.getQueryData(key);
    expect(confirmed).toMatchObject({ kind: "confirmed", sequence: 1 });

    act(() => {
      WatchedBackgroundJobsStore.retire(scope, JOB_1_ID);
    });
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: key, exact: true });
    });
    expect(queryClient.getQueryData(key)).toEqual(confirmed);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("aborts pending reads on account switch and sign-out", async () => {
    const switchDeferred = makeDeferred<JobReply>();
    const signOutDeferred = makeDeferred<JobReply>();
    let call = 0;
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: () => {
        call += 1;
        return call === 1 ? switchDeferred.promise : signOutDeferred.promise;
      },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const scopeA = await harness.activateUser({
      userId: USER_A_ID,
      mainGeneration: 1,
    });
    const hookA = mountJob(JOB_1_ID);

    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(false);
    const scopeB = await harness.activateUser({
      userId: USER_B_ID,
      mainGeneration: 2,
    });
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(true);
    await settleDeferred(
      switchDeferred,
      rowsReply(makeJobRow({ status: "running", progress_current: 5 })),
    );
    expect(hookA.result.current).toEqual({ job: undefined, isActive: false });
    expect(
      queryClient.getQueryData(BackgroundJobKeys.byId(scopeA, JOB_1_ID)),
    ).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    hookA.unmount();

    const hookB = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(harness.byIdSignals[1]?.aborted).toBe(false);
    harness.signOut();
    await advanceTimers(0);
    expect(harness.byIdSignals[1]?.aborted).toBe(true);
    await settleDeferred(
      signOutDeferred,
      rowsReply(makeJobRow({ created_by: USER_B_ID, status: "succeeded" })),
    );
    expect(
      queryClient.getQueryData(BackgroundJobKeys.byId(scopeB, JOB_1_ID)),
    ).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    hookB.unmount();
  });

  it("keeps Fetch #2 abortable after stale Fetch #1 settles", async () => {
    const fetch1 = makeDeferred<JobReply>();
    const fetch2 = makeDeferred<JobReply>();
    const { onError, harness, mountJob } = createJobTestContext({
      abortRejects: false,
      initialById: ({ jobId }) => {
        return jobId === JOB_1_ID ? fetch1.promise : fetch2.promise;
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(false);
    hook.rerender({ jobId: JOB_2_ID });
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(true);
    expect(harness.byIdSignals[1]?.aborted).toBe(false);

    await settleDeferred(fetch1, rowsReply(makeRunningRow({ id: JOB_1_ID })));
    act(() => {
      WatchedBackgroundJobsStore.retire(scope, JOB_2_ID);
    });
    await advanceTimers(0);
    expect(harness.byIdSignals[1]?.aborted).toBe(true);
    await settleDeferred(fetch2, rowsReply(makeRunningRow({ id: JOB_2_ID })));
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });
});
