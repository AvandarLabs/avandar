/**
 * Session binding, cross-account isolation, same-ID ABA, auth suspension,
 * forbidden retirement, unmount cancellation, handover fencing, guarded
 * reconcile, and mid-invalidation switch tests for `useBackgroundJob`.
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

import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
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

describe("useBackgroundJob session isolation and lifecycle fencing", () => {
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

  it("binds IDs to session, blocks switches/ABA, allows B", async () => {
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: ({ userId }) => {
        return rowsReply(makeRunningRow({ created_by: userId }));
      },
    });
    const scopeA = await harness.activateUser({
      userId: USER_A_ID,
      mainGeneration: 1,
    });
    const { result, rerender, unmount } = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(harness.getById).toHaveBeenCalledTimes(1);
    expect(result.current.job?.createdBy).toBe(USER_A_ID);
    expect(JobProgressStore.getAllJobs()).toHaveLength(1);
    await harness.activateUser({ userId: USER_B_ID, mainGeneration: 2 });
    await advanceTimers(4_000);
    expect(result.current).toEqual({ job: undefined, isActive: false });
    expect(harness.getById).toHaveBeenCalledTimes(1);
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    const keyA = BackgroundJobKeys.byId(scopeA, JOB_1_ID);
    expect(queryClient.getQueryData(keyA)).toBeUndefined();
    await harness.activateUser({ userId: USER_A_ID, mainGeneration: 3 });
    await advanceTimers(4_000);
    expect(harness.getById).toHaveBeenCalledTimes(1);
    await harness.activateUser({ userId: USER_B_ID, mainGeneration: 4 });
    rerender({ jobId: undefined });
    await advanceTimers(0);
    rerender({ jobId: JOB_1_ID });
    await advanceTimers(0);
    expect(harness.getById).toHaveBeenCalledTimes(2);
    expect(harness.getById).toHaveBeenLastCalledWith(
      expect.objectContaining({ userId: USER_B_ID, jobId: JOB_1_ID }),
    );
    expect(result.current.job?.createdBy).toBe(USER_B_ID);
    expect(onError).not.toHaveBeenCalled();
    unmount();
  });

  it("blocks undefined, signed-out, offline, and 403 reads", async () => {
    const { queryClient, onError, harness, mountJob } = createJobTestContext();
    const { invalidated } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
    });
    const checkingHook = mountJob(JOB_1_ID);
    await advanceTimers(4_000);
    harness.signOut();
    const signedOutHook = mountJob(JOB_1_ID);
    await advanceTimers(4_000);
    harness.state.ipcAvailable = false;
    await harness.activateUser({ userId: USER_A_ID, mainGeneration: 1 });
    const unavailableHook = mountJob(JOB_1_ID);
    await advanceTimers(4_000);
    harness.state.ipcAvailable = true;
    const scope = await harness.activateUser({
      userId: USER_A_ID,
      mainGeneration: 2,
    });
    const undefinedHook = mountJob(undefined);
    await advanceTimers(4_000);
    expect(harness.getById).toHaveBeenCalledTimes(0);
    [checkingHook, signedOutHook, unavailableHook, undefinedHook].forEach(
      (hook) => {
        hook.unmount();
      },
    );
    let forbid = false;
    harness.state.byIdHandler = () => {
      return forbid
        ? { kind: "failure", reason: "http", status: 403, data: null }
        : rowsReply(makeRunningRow());
    };
    const deniedHook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    forbid = true;
    await advanceTimers(2_000);
    expect(deniedHook.result.current).toEqual({
      job: undefined,
      isActive: false,
    });
    const key = BackgroundJobKeys.byId(scope, JOB_1_ID);
    expect(queryClient.getQueryData(key)).toMatchObject({
      kind: "confirmed",
      row: null,
    });
    expect(invalidated).toEqual([]);
    deniedHook.unmount();
    const callsAtRetire = harness.getById.mock.calls.length;
    const replayHook = mountJob(JOB_1_ID);
    await advanceTimers(4_000);
    expect(harness.getById).toHaveBeenCalledTimes(callsAtRetire);
    expect(onError).not.toHaveBeenCalled();
    replayHook.unmount();
  });

  it("suspends on 401 without dropping data until recovery", async () => {
    const startProps = {
      status: "running" as const,
      progress_current: 2,
      progress_total: 8,
      heartbeat_at: new Date(0).toISOString(),
    };
    const updatedRow = makeRunningRow({
      progress_current: 6,
      progress_total: 8,
      heartbeat_at: new Date(60_000).toISOString(),
    });
    let mode: "running" | "authFail" | "recovered" = "running";
    const { onError, harness, mountJob } = createJobTestContext({
      initialById: () => {
        if (mode === "authFail") {
          return { kind: "failure", reason: "http", status: 401, data: null };
        }
        return rowsReply(
          mode === "recovered" ? updatedRow : makeJobRow(startProps),
        );
      },
    });
    await harness.activateUser({ userId: USER_A_ID });
    const { result, unmount } = mountJob(JOB_1_ID);

    await advanceTimers(0);
    expect(result.current).toEqual({
      job: makeJobModel(startProps),
      isActive: true,
    });

    mode = "authFail";
    harness.state.sessionOffline = true;
    await advanceTimers(2_000);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    const callsAtSuspend = harness.getById.mock.calls.length;
    await advanceTimers(60_000);
    expect(harness.getById).toHaveBeenCalledTimes(callsAtSuspend);
    expect(result.current).toEqual({
      job: makeJobModel(startProps),
      isActive: true,
    });
    mode = "recovered";
    harness.state.sessionOffline = false;
    await act(async () => {
      await JobSession.recheck();
    });
    await advanceTimers(0);
    expect(harness.getById).toHaveBeenCalledTimes(callsAtSuspend + 1);
    expect(result.current.job?.progressCurrent).toBe(6);
    expect(onError).not.toHaveBeenCalled();
    unmount();
  });

  it("aborts on sole unmount and fences handover replies", async () => {
    const firstDeferred = makeDeferred<JobReply>();
    let callNum = 0;
    const { queryClient, onError, harness, mountJob } = createJobTestContext({
      showPanel: true,
      initialById: () => {
        callNum += 1;
        return callNum === 1
          ? firstDeferred.promise
          : rowsReply(makeRunningRow());
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    const sole = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(false);
    sole.unmount();
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(true);
    await settleDeferred(
      firstDeferred,
      rowsReply(makeJobRow({ status: "succeeded" })),
    );
    await advanceTimers(2_000);
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.lastRow,
    ).toBeUndefined();
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    expect(invalidateSpy).not.toHaveBeenCalled();

    const staleDeferred = makeDeferred<JobReply>();
    callNum = 0;
    harness.state.byIdHandler = () => {
      callNum += 1;
      return callNum === 1
        ? staleDeferred.promise
        : rowsReply(
            makeRunningRow({ progress_current: 7, progress_total: 10 }),
          );
    };
    const firstOwner = mountJob(JOB_1_ID);
    const secondOwner = mountJob(JOB_1_ID);
    await advanceTimers(0);
    firstOwner.unmount();
    await advanceTimers(0);
    expect(secondOwner.result.current.job?.progressCurrent).toBe(7);
    await settleDeferred(
      staleDeferred,
      rowsReply(makeJobRow({ status: "succeeded" })),
    );
    expect(secondOwner.result.current.isActive).toBe(true);
    expect(secondOwner.result.current.job?.progressCurrent).toBe(7);
    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    secondOwner.unmount();
  });

  it("aborts invalidation on switch and guards manual reconcile", async () => {
    const cancelGate = makeDeferred<void>();
    let replyRow = makeRunningRow({ heartbeat_at: new Date(0).toISOString() });
    const { queryClient, onError, harness, wrapper, mountJob } =
      createJobTestContext({
        initialById: () => {
          return rowsReply(replyRow);
        },
      });
    const { keys, invalidated } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
      onCancel: async (queryKey) => {
        if (JSON.stringify(queryKey) === JSON.stringify(keys.foundKey)) {
          await cancelGate.promise;
        }
      },
    });
    await harness.activateUser({ userId: USER_A_ID, mainGeneration: 1 });
    const { unmount } = mountJob(JOB_1_ID);

    await advanceTimers(0);
    replyRow = makeJobRow({ status: "succeeded" });
    await advanceTimers(2_000);
    const scopeB = await harness.activateUser({
      userId: USER_B_ID,
      mainGeneration: 2,
    });
    await settleDeferred(cancelGate, undefined);
    expect(invalidated).toEqual([]);
    unmount();

    let step = 1;
    harness.state.byIdHandler = () => {
      return rowsReply(
        makeRunningRow({
          id: JOB_2_ID,
          created_by: USER_B_ID,
          progress_current: step,
        }),
      );
    };
    WatchedBackgroundJobsStore.follow(scopeB, JOB_2_ID);
    WatchedBackgroundJobsStore.claim(scopeB, JOB_2_ID, "rec-owner");
    const ownerRead = renderHook(() => {
      return useBackgroundJobRead(scopeB, JOB_2_ID, "rec-owner");
    }, { wrapper });
    const otherRead = renderHook(() => {
      return useBackgroundJobRead(scopeB, JOB_2_ID, "rec-other");
    }, { wrapper });
    await advanceTimers(0);
    step = 2;
    act(() => {
      otherRead.result.current.reconcile();
    });
    await advanceTimers(0);
    expect(WatchedBackgroundJobsStore.get(scopeB, JOB_2_ID)?.readSequence).toBe(
      2,
    );
    const callsBeforeRetire = harness.getById.mock.calls.length;
    act(() => {
      WatchedBackgroundJobsStore.retire(scopeB, JOB_2_ID);
      ownerRead.result.current.reconcile();
    });
    await advanceTimers(0);
    expect(harness.getById).toHaveBeenCalledTimes(callsBeforeRetire);
    expect(onError).not.toHaveBeenCalled();
    ownerRead.unmount();
    otherRead.unmount();
  });
});
