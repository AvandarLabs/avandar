/**
 * Observer handover settlement without duplicate cancel, sole-observer unmount
 * suppression, non-owner cancel abandonment and retarget/ABA isolation, and
 * account-change callback fencing tests for `useBackgroundJob` cancellation.
 */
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

import { SessionExpiredError } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import * as BackgroundJobClientModule from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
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

describe("useBackgroundJob cancel handover, unmount, and retarget safety", () => {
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

  it("recovers active owner cleanly when non-owner cancel hook unmounts mid-cancel", async () => {
    const cancelGate = makeDeferred<JobReply>();
    const { state, onError, wrapper, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = () => {
      return cancelGate.promise;
    };
    const scope = await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const ownerHook = mountJob(JOB_1_ID);
    const nonOwnerHook = renderHook(
      () => {
        return useCancelBackgroundJob({
          scope,
          jobId: JOB_1_ID,
          reconcile: vi.fn(),
        });
      },
      { wrapper },
    );
    await advanceTimers(0);
    act(() => {
      nonOwnerHook.result.current!();
    });
    await advanceTimers(0);
    expect(panelText()).toContain("Cancelling…");
    expect(cancelButton()).toBeNull();

    nonOwnerHook.unmount();
    await advanceTimers(2_000);
    expect(panelText()).not.toContain("Cancelling…");
    expect(cancelButton()).not.toBeNull();
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.cancellation.status,
    ).toBe("idle");

    await settleDeferred(cancelGate, { kind: "rpcAccepted", data: null });
    expect(cancelButton()).not.toBeNull();

    const cancelGate2 = makeDeferred<JobReply>();
    state.onCancel = ({ defaultCancel }) => {
      defaultCancel();
      return cancelGate2.promise;
    };
    const nonOwner2 = renderHook(
      () => {
        return useCancelBackgroundJob({
          scope,
          jobId: JOB_1_ID,
          reconcile: vi.fn(),
        });
      },
      { wrapper },
    );
    act(() => {
      nonOwner2.result.current!();
    });
    await advanceTimers(0);
    nonOwner2.unmount();
    await advanceTimers(2_000);
    expect(panelText()).toContain("Cancelled.");
    expect(ownerHook.result.current.job?.status).toBe("cancelled");
    await settleDeferred(cancelGate2, { kind: "rpcAccepted", data: null });
    expect(onError).not.toHaveBeenCalled();
    ownerHook.unmount();
  });

  it("fences retargeted and ABA cancel callbacks from settling or suspending session", async () => {
    const cancelGate = makeDeferred<JobReply>();
    const reconcileSpy = vi.fn();
    const { state, onError, wrapper, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = () => {
      return cancelGate.promise;
    };
    const scope = await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const ownerHook = mountJob(JOB_1_ID);
    const callerHook = renderHook(
      (props: { jobId: BackgroundJob.Id }) => {
        return useCancelBackgroundJob({
          scope,
          jobId: props.jobId,
          reconcile: reconcileSpy,
        });
      },
      { wrapper, initialProps: { jobId: JOB_1_ID } },
    );
    await advanceTimers(0);
    act(() => {
      callerHook.result.current!();
    });
    await advanceTimers(0);
    expect(panelText()).toContain("Cancelling…");

    const settleSpy = vi.spyOn(WatchedBackgroundJobsStore, "settleCancel");
    const syncSpy = vi.spyOn(BackgroundJobProgressMirror, "syncCancelState");
    // Retarget JOB_1 -> JOB_2 -> JOB_1 (ABA) while first cancel is in flight.
    callerHook.rerender({ jobId: JOB_2_ID });
    callerHook.rerender({ jobId: JOB_1_ID });

    await settleDeferred(cancelGate, {
      kind: "failure",
      reason: "http",
      status: 500,
      data: null,
    });
    expect(settleSpy).not.toHaveBeenCalled();
    expect(syncSpy).not.toHaveBeenCalled();
    expect(reconcileSpy).not.toHaveBeenCalled();
    expect(panelText()).not.toContain(
      "We could not confirm that this run was cancelled",
    );

    await advanceTimers(2_000);
    expect(panelText()).not.toContain("Cancelling…");
    expect(cancelButton()).not.toBeNull();

    // Direct SessionExpiredError after retarget must not suspend JobSession.
    const expiredGate = makeDeferred<void>();
    const origForSession = BackgroundJobClientModule.forJobSession;
    vi.spyOn(BackgroundJobClientModule, "forJobSession").mockImplementation(
      (ticket, signal) => {
        const ops = origForSession(ticket, signal);
        return {
          ...ops,
          cancel: async () => {
            await expiredGate.promise;
            throw new SessionExpiredError("background_jobs/cancel");
          },
        };
      },
    );
    const suspendSpy = vi.spyOn(JobSession, "suspend");
    act(() => {
      callerHook.result.current!();
    });
    await advanceTimers(0);
    callerHook.rerender({ jobId: JOB_2_ID });
    await settleDeferred(expiredGate, undefined);
    expect(suspendSpy).not.toHaveBeenCalled();
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(onError).not.toHaveBeenCalled();
    callerHook.unmount();
    ownerHook.unmount();
  });
});
