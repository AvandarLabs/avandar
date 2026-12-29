/**
 * Observer handover settlement without duplicate cancel, sole-observer unmount
 * suppression, account-change callback fencing, scoped mutation key, and
 * offline no-replay gating tests for `useBackgroundJob` cancellation.
 */
import { onlineManager } from "@tanstack/react-query";
import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase call");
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
import { useCancelBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useCancelBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  ACCOUNT_B_ID,
  cancelButton,
  clickCancelTwice,
  createCancelTestContext,
  CREATOR_NO_DATASET_ID,
  panelText,
} from "./useBackgroundJob.cancel.fixtures";
import {
  advanceTimers,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  resetAllJobTestSingletons,
  settleDeferred,
} from "./useBackgroundJob.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

describe("useBackgroundJob cancel handover, unmount, and offline safety", () => {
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

  it("lets the next owner settle pending state on handover without a second cancel", async () => {
    const cancel1 = makeDeferred<JobReply>();
    let cancelCount = 0;
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = ({ defaultCancel }) => {
      cancelCount += 1;
      return cancelCount === 1 ? cancel1.promise : defaultCancel();
    };

    const scope = await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const ownerHook = mountJob(JOB_1_ID, { showPanel: false });
    const standbyHook = mountJob(JOB_1_ID, { showPanel: true });
    await advanceTimers(0);

    clickCancelTwice();
    await advanceTimers(0);
    expect(state.cancelCalls).toHaveLength(1);
    expect(panelText()).toContain("Cancelling…");

    ownerHook.unmount();
    await advanceTimers(0);
    expect(state.cancelCalls).toHaveLength(1);
    expect(panelText()).not.toContain("Cancelling…");
    expect(cancelButton()).not.toBeNull();

    const cancel2 = makeDeferred<JobReply>();
    state.onCancel = ({ defaultCancel }) => {
      return cancel2.promise.then(() => {
        return defaultCancel();
      });
    };
    act(() => {
      fireEvent.click(cancelButton()!);
    });
    await advanceTimers(0);
    expect(state.cancelCalls).toHaveLength(2);
    expect(panelText()).toContain("Cancelling…");

    await settleDeferred(cancel1, {
      kind: "failure",
      reason: "http",
      status: 500,
      data: null,
    });
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.cancellation.status,
    ).toBe("pending");
    expect(panelText()).toContain("Cancelling…");

    await settleDeferred(cancel2, { kind: "rpcAccepted", data: null });
    expect(panelText()).toContain("Cancelled.");
    expect(onError).not.toHaveBeenCalled();
    standbyHook.unmount();
  });

  it("ignores late cancel callbacks after sole observer unmount", async () => {
    const cancelGate = makeDeferred<JobReply>();
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = () => {
      return cancelGate.promise;
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    clickCancelTwice();
    await advanceTimers(0);

    hook.unmount();
    const versionAfterUnmount = WatchedBackgroundJobsStore.getVersion();
    const readsAfterUnmount = state.executedOps.filter((op) => {
      return op === "byId";
    }).length;

    await settleDeferred(cancelGate, { kind: "rpcAccepted", data: null });
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(versionAfterUnmount);
    expect(
      state.executedOps.filter((op) => {
        return op === "byId";
      }).length,
    ).toBe(readsAfterUnmount);
    expect(onError).not.toHaveBeenCalled();
  });

  it("blocks superseded account-A cancel callbacks from writing into account B", async () => {
    const cancelA = makeDeferred<JobReply>();
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = ({ userId, defaultCancel }) => {
      return userId === CREATOR_NO_DATASET_ID
        ? cancelA.promise
        : defaultCancel();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID, mainGeneration: 1 });
    const hookA = mountJob(JOB_1_ID);
    await advanceTimers(0);
    clickCancelTwice();

    const scopeB = await activateUser({
      userId: ACCOUNT_B_ID,
      mainGeneration: 2,
    });
    const writesIntoB: number[] = [];
    const unsubStore = WatchedBackgroundJobsStore.subscribe(() => {
      writesIntoB.push(WatchedBackgroundJobsStore.getVersion());
    });
    const unsubPanel = JobProgressStore.subscribe(() => {
      writesIntoB.push(JobProgressStore.getVersion());
    });
    const readsBefore = state.executedOps.filter((op) => {
      return op === "byId";
    }).length;

    await settleDeferred(cancelA, { kind: "rpcAccepted", data: null });
    unsubStore();
    unsubPanel();

    expect(writesIntoB).toHaveLength(0);
    expect(
      state.executedOps.filter((op) => {
        return op === "byId";
      }).length,
    ).toBe(readsBefore);
    expect(WatchedBackgroundJobsStore.activeIds(scopeB)).toEqual([]);
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    expect(onError).not.toHaveBeenCalled();
    hookA.unmount();
  });

  it("gates useCancelBackgroundJob by readiness, scoped key, and offline guard", async () => {
    const { state, queryClient, onError, wrapper, activateUser, mountJob } =
      createCancelTestContext();
    const scope = await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const reconcileSpy = vi.fn();
    const directHook = renderHook(
      () => {
        return useCancelBackgroundJob({
          scope,
          jobId: JOB_1_ID,
          reconcile: reconcileSpy,
        });
      },
      { wrapper },
    );
    expect(directHook.result.current).toBeUndefined();

    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(directHook.result.current).toBeTypeOf("function");

    act(() => {
      onlineManager.setOnline(false);
    });
    expect(cancelButton()).toBeNull();
    expect(directHook.result.current).toBeUndefined();

    act(() => {
      onlineManager.setOnline(true);
    });
    expect(state.cancelCalls).toEqual([]);
    expect(cancelButton()).not.toBeNull();

    clickCancelTwice();
    await advanceTimers(0);
    const mutations = queryClient.getMutationCache().getAll();
    expect(mutations).toHaveLength(1);
    expect(mutations[0]?.options.mutationKey).toEqual([
      ...BackgroundJobKeys.scope(scope),
      "cancel",
      JOB_1_ID.toLowerCase(),
    ]);
    expect(mutations[0]?.options.retry).toBe(0);
    expect(mutations[0]?.options.networkMode).toBe("always");
    expect(onError).not.toHaveBeenCalled();
    directHook.unmount();
    hook.unmount();
  });

  it("ignores captured onCancel callbacks after unmount or target change", async () => {
    const { state, onError, wrapper, activateUser, mountJob } =
      createCancelTestContext();
    const scope = await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const standby = mountJob(JOB_1_ID);
    await advanceTimers(0);
    const retargetHook = renderHook(
      (props: { jobId: BackgroundJob.Id }) => {
        return useCancelBackgroundJob({
          scope,
          jobId: props.jobId,
          reconcile: vi.fn(),
        });
      },
      { wrapper, initialProps: { jobId: JOB_1_ID } },
    );
    const capturedBeforeRetarget = retargetHook.result.current!;
    retargetHook.rerender({ jobId: JOB_2_ID });

    const unmountHook = renderHook(
      () => {
        return useCancelBackgroundJob({
          scope,
          jobId: JOB_1_ID,
          reconcile: vi.fn(),
        });
      },
      { wrapper },
    );
    const capturedBeforeUnmount = unmountHook.result.current!;
    unmountHook.unmount();

    const storeBefore = WatchedBackgroundJobsStore.getVersion();
    const panelBefore = JobProgressStore.getVersion();
    act(() => {
      capturedBeforeRetarget();
      capturedBeforeUnmount();
    });
    await advanceTimers(0);
    expect(WatchedBackgroundJobsStore.getVersion()).toBe(storeBefore);
    expect(JobProgressStore.getVersion()).toBe(panelBefore);
    expect(state.cancelCalls).toEqual([]);
    expect(onError).not.toHaveBeenCalled();
    retargetHook.unmount();
    standby.unmount();
  });

  it("never replays a network-failed cancel when connectivity returns", async () => {
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = () => {
      state.online = false;
      onlineManager.setOnline(false);
      return { kind: "failure", reason: "network", status: 0, data: null };
    };
    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);

    clickCancelTwice();
    await advanceTimers(0);
    expect(state.cancelCalls).toEqual([{ p_job_id: JOB_1_ID }]);

    state.online = true;
    act(() => {
      onlineManager.setOnline(true);
    });
    await advanceTimers(2_000);
    expect(state.cancelCalls).toEqual([{ p_job_id: JOB_1_ID }]);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });
});
