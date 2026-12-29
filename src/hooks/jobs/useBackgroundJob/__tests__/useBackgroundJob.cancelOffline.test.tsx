/**
 * Scoped mutation key, direct `useCancelBackgroundJob` gating, and offline
 * no-replay regression tests for background job cancellation.
 */
import { onlineManager } from "@tanstack/react-query";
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

import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { useCancelBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useCancelBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  cancelButton,
  clickCancelTwice,
  createCancelTestContext,
  CREATOR_NO_DATASET_ID,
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

describe("useBackgroundJob cancel gating and offline safety", () => {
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

  it("keeps cancel disabled after suspended-to-ready recovery while post-recovery getById is pending", async () => {
    const recoveryRead = makeDeferred<JobReply>();
    let reads = 0;
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onById = ({ defaultRead }) => {
      reads += 1;
      return reads === 2 ? recoveryRead.promise : defaultRead();
    };

    const scope = await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const snap1 = JobSession.getSnapshot();
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(cancelButton()).not.toBeNull();

    // Suspend -> ready with post-recovery getById still in flight.
    act(() => {
      JobSession.suspend({ scope, revision: snap1.revision });
    });
    expect(cancelButton()).toBeNull();

    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(reads).toBe(2);
    expect(cancelButton()).toBeNull();
    expect(
      WatchedBackgroundJobsStore.beginCancel(scope, JOB_1_ID),
    ).toBeUndefined();
    expect(state.cancelCalls).toEqual([]);

    // Once fresh rev-3 getById confirms active, cancel is offered again.
    await settleDeferred(recoveryRead, {
      kind: "rows",
      rows: [state.rows.get(JOB_1_ID.toLowerCase())!],
    });
    expect(cancelButton()).not.toBeNull();

    clickCancelTwice();
    await advanceTimers(0);
    expect(state.cancelCalls).toEqual([{ p_job_id: JOB_1_ID }]);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });
});
