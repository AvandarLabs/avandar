/**
 * Transient cancel failure recovery, inconclusive post-cancel read retries,
 * suspended reconnect reconciliation, and terminal-before-RPC race tests for
 * `useBackgroundJob` cancellation.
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

import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobProgressMirror } from "@/hooks/jobs/useBackgroundJob/BackgroundJobProgressMirror";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import {
  cancelButton,
  clickCancelTwice,
  createCancelTestContext,
  CREATOR_NO_DATASET_ID,
  DATASET_VIEWER_ID,
  panelText,
} from "./useBackgroundJob.cancel.fixtures";
import {
  advanceTimers,
  DATASET_A_ID,
  JOB_1_ID,
  makeDeferred,
  makeJobModel,
  makeJobRow,
  resetAllJobTestSingletons,
  SAVED_LOCATIONS,
  settleDeferred,
  setupDatasetInvalidationTracking,
} from "./useBackgroundJob.fixtures";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

describe("useBackgroundJob cancel failure recovery and races", () => {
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

  it("permits retry after transient cancel failure only once a fresh read confirms active", async () => {
    const freshRead = makeDeferred<JobReply>();
    let reads = 0;
    let failFirstCancel = true;
    const { state, queryClient, onError, activateUser, mountJob } =
      createCancelTestContext();
    const { keys } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
    });
    state.onCancel = ({ defaultCancel }) => {
      if (failFirstCancel) {
        failFirstCancel = false;
        return { kind: "failure", reason: "http", status: 500, data: null };
      }
      return defaultCancel();
    };
    state.onById = ({ defaultRead }) => {
      reads += 1;
      return reads === 2 ? freshRead.promise : defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);

    clickCancelTwice();
    await advanceTimers(0);
    expect(panelText()).toContain(
      "We could not confirm that this run was cancelled",
    );
    expect(panelText()).not.toContain("Cancelling…");
    expect(cancelButton()).toBeNull();
    expect(hook.result.current.isActive).toBe(true);

    await settleDeferred(freshRead, {
      kind: "rows",
      rows: [state.rows.get(JOB_1_ID.toLowerCase())!],
    });
    expect(cancelButton()).not.toBeNull();
    expect(queryClient.getQueryData(keys.foundKey)).toEqual(SAVED_LOCATIONS);

    act(() => {
      fireEvent.click(cancelButton()!);
    });
    await advanceTimers(0);
    expect(panelText()).toContain("Cancelled.");
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("keeps terminal status observed before RPC settlement and ignores late RPC error", async () => {
    const cancelGate = makeDeferred<JobReply>();
    let reads = 0;
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = () => {
      return cancelGate.promise;
    };
    state.onById = ({ defaultRead }) => {
      reads += 1;
      if (reads === 2) {
        const doneRow = makeJobRow({
          id: JOB_1_ID,
          created_by: CREATOR_NO_DATASET_ID,
          status: "succeeded",
          result: { foundCount: 87, notFoundCount: 6 },
        });
        state.rows.set(JOB_1_ID.toLowerCase(), doneRow);
      }
      return defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);

    clickCancelTwice();
    expect(panelText()).toContain("Cancelling…");

    await advanceTimers(2_000);
    expect(panelText()).toContain("Found 87 of 93 locations");
    expect(panelText()).not.toContain("Cancelled");

    await settleDeferred(cancelGate, {
      kind: "failure",
      reason: "cancel_not_allowed",
      status: 403,
      data: null,
    });
    expect(panelText()).toContain("Found 87 of 93 locations");
    expect(panelText()).not.toContain("Only the person who started this run");
    expect(reads).toBe(2);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("retries inconclusive post-cancel reads at 2 s and never leaves a stuck action on active read", async () => {
    let readStep = 0;
    let shouldFailPostCancelRead = true;
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = () => {
      return { kind: "rpcAccepted", data: null };
    };
    state.onById = ({ defaultRead }) => {
      readStep += 1;
      if (readStep === 2 && shouldFailPostCancelRead) {
        return { kind: "failure", reason: "http", status: 500, data: null };
      }
      return defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);

    clickCancelTwice();
    await advanceTimers(0);
    expect(panelText()).toContain("Cancelling…");
    expect(panelText()).toContain(
      "Could not get the latest progress. We will keep trying. If this message stays, check your internet connection.",
    );
    expect(panelText()).not.toContain("Finding locations keeps going");
    expect(panelText()).not.toContain("in a few seconds");
    expect(cancelButton()).toBeNull();

    shouldFailPostCancelRead = false;
    await advanceTimers(2_000);
    expect(readStep).toBe(3);
    expect(panelText()).not.toContain("Cancelling…");
    expect(cancelButton()).not.toBeNull();
    expect(hook.result.current.isActive).toBe(true);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("shows neutral refresh copy and hides cancel when both cancel and immediate read fail until active is confirmed", async () => {
    let reads = 0;
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = () => {
      return { kind: "failure", reason: "http", status: 500, data: null };
    };
    state.onById = ({ defaultRead }) => {
      reads += 1;
      if (reads === 2) {
        return { kind: "failure", reason: "http", status: 500, data: null };
      }
      return defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);

    clickCancelTwice();
    await advanceTimers(0);
    expect(reads).toBe(2);
    expect(panelText()).toContain(
      "Could not get the latest progress. We will keep trying. If this message stays, check your internet connection.",
    );
    expect(panelText()).not.toContain("Finding locations keeps going");
    expect(cancelButton()).toBeNull();

    await advanceTimers(2_000);
    expect(reads).toBe(3);
    expect(cancelButton()).not.toBeNull();
    expect(hook.result.current.isActive).toBe(true);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("reconciles on reconnect when suspended during post-cancel confirmation without resending cancel", async () => {
    let reads = 0;
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onById = ({ defaultRead }) => {
      reads += 1;
      if (reads === 2) {
        return { kind: "failure", reason: "http", status: 401, data: null };
      }
      return defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);

    clickCancelTwice();
    await advanceTimers(0);
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(panelText()).toContain("Cancelling…");
    expect(cancelButton()).toBeNull();

    await advanceTimers(6_000);
    expect(state.cancelCalls).toHaveLength(1);

    await act(async () => {
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(panelText()).toContain("Cancelled.");
    expect(state.cancelCalls).toHaveLength(1);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("restores cancel button when refusal or transient failure batches with immediate active read", async () => {
    const viewerCtx = createCancelTestContext();
    const viewerScope = await viewerCtx.activateUser({
      userId: DATASET_VIEWER_ID,
    });
    const viewerHook = viewerCtx.mountJob(JOB_1_ID);
    await advanceTimers(0);
    const viewerBtn = cancelButton();
    expect(viewerBtn).not.toBeNull();

    // Batch cancel strip + refusal + immediate active confirmation in one tick.
    const activeJob = makeJobModel({
      id: JOB_1_ID,
      created_by: CREATOR_NO_DATASET_ID,
      status: "running",
      progress_current: 5,
      progress_total: 10,
    });
    act(() => {
      const lease = WatchedBackgroundJobsStore.beginCancel(
        viewerScope,
        JOB_1_ID,
      )!;
      BackgroundJobProgressMirror.syncCancelState({
        scope: viewerScope,
        jobId: JOB_1_ID,
      });
      WatchedBackgroundJobsStore.settleCancel(lease, "refused");
      const readLease = WatchedBackgroundJobsStore.beginRead(
        viewerScope,
        JOB_1_ID,
      )!;
      WatchedBackgroundJobsStore.acceptRead(readLease, activeJob);
      BackgroundJobProgressMirror.showConfirmedRead({
        scope: viewerScope,
        job: activeJob,
      });
    });
    expect(panelText()).toContain("Only the person who started this run");
    expect(cancelButton()).not.toBeNull();
    expect(viewerCtx.onError).not.toHaveBeenCalled();
    viewerHook.unmount();

    resetAllJobTestSingletons();
    let failFirst = true;
    const retryCtx = createCancelTestContext();
    retryCtx.state.onCancel = ({ defaultCancel }) => {
      if (failFirst) {
        failFirst = false;
        return { kind: "failure", reason: "http", status: 500, data: null };
      }
      return defaultCancel();
    };
    await retryCtx.activateUser({ userId: CREATOR_NO_DATASET_ID });
    const retryHook = retryCtx.mountJob(JOB_1_ID);
    await advanceTimers(0);
    const retryBtn = cancelButton();
    expect(retryBtn).not.toBeNull();

    await act(async () => {
      fireEvent.click(retryBtn!);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(panelText()).toContain(
      "We could not confirm that this run was cancelled",
    );
    expect(cancelButton()).not.toBeNull();

    act(() => {
      fireEvent.click(cancelButton()!);
    });
    await advanceTimers(0);
    expect(panelText()).toContain("Cancelled.");
    expect(retryCtx.onError).not.toHaveBeenCalled();
    retryHook.unmount();
  });
});
