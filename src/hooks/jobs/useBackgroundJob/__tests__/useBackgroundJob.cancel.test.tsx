/**
 * Authorized cancellation reconciliation tests covering creator-without-dataset
 * access, visible dataset editor, non-creator viewer refusal, removed creator,
 * deleted row, completion and failure races, and delayed pre-cancel polls.
 */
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

import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import {
  cancelButton,
  clickCancelTwice,
  createCancelTestContext,
  CREATOR_NO_DATASET_ID,
  DATASET_EDITOR_ID,
  DATASET_VIEWER_ID,
  panelText,
  REMOVED_CREATOR_ID,
} from "./useBackgroundJob.cancel.fixtures";
import {
  advanceTimers,
  DATASET_A_ID,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  SAVED_LOCATIONS,
  settleDeferred,
  setupDatasetInvalidationTracking,
} from "./useBackgroundJob.fixtures";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

describe("useBackgroundJob cancel authorization and reconciliation", () => {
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

  it("cancels once for a creator without dataset visibility and keeps saved locations", async () => {
    const cancelGate = makeDeferred<JobReply>();
    const { state, queryClient, onError, activateUser, mountJob } =
      createCancelTestContext();
    const { keys, invalidated } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
    });
    const beforeSaved = state.savedLocations.map((loc) => {
      return { ...loc };
    });
    state.onCancel = ({ defaultCancel }) => {
      return cancelGate.promise.then(() => {
        return defaultCancel();
      });
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(cancelButton()).not.toBeNull();

    clickCancelTwice();
    expect(panelText()).toContain("Cancelling…");
    expect(cancelButton()).toBeNull();
    await advanceTimers(0);
    expect(state.cancelCalls).toEqual([{ p_job_id: JOB_1_ID }]);

    await settleDeferred(cancelGate, { kind: "rpcAccepted", data: null });
    expect(state.rows.get(JOB_1_ID.toLowerCase())?.status).toBe("cancelled");
    expect(state.claims.has(JOB_1_ID.toLowerCase())).toBe(false);
    expect(state.payloads.has(JOB_1_ID.toLowerCase())).toBe(false);
    expect(state.savedLocations).toEqual(beforeSaved);
    expect(state.locationWrites).toEqual([]);
    expect(queryClient.getQueryData(keys.foundKey)).toEqual(SAVED_LOCATIONS);
    expect(invalidated).toContainEqual(keys.foundKey);
    expect(panelText()).toContain("Cancelled.");
    expect(hook.result.current.isActive).toBe(false);
    expect(
      state.executedOps.every((op) => {
        return op === "byId" || op === "cancel" || op === "wake";
      }),
    ).toBe(true);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("allows a visible non-creator dataset editor to cancel without local rejection", async () => {
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    await activateUser({ userId: DATASET_EDITOR_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(cancelButton()).not.toBeNull();

    clickCancelTwice();
    await advanceTimers(0);
    expect(state.cancelCalls).toEqual([{ p_job_id: JOB_1_ID }]);
    expect(state.rows.get(JOB_1_ID.toLowerCase())?.status).toBe("cancelled");
    expect(state.savedLocations).toEqual(SAVED_LOCATIONS);
    expect(state.locationWrites).toEqual([]);
    expect(panelText()).toContain("Cancelled.");
    expect(hook.result.current.isActive).toBe(false);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("keeps completed and failed outcomes with saved data when job ends before RPC", async () => {
    const { state, queryClient, onError, activateUser, mountJob } =
      createCancelTestContext();
    const { keys } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
    });
    const completed = makeJobRow({
      id: JOB_1_ID,
      created_by: CREATOR_NO_DATASET_ID,
      status: "succeeded",
      progress_current: 93,
      progress_total: 93,
      result: { foundCount: 87, notFoundCount: 6 },
    });
    state.onCancel = ({ jobId, defaultCancel }) => {
      if (jobId === JOB_1_ID) {
        state.rows.set(JOB_1_ID.toLowerCase(), completed);
      } else {
        state.rows.set(
          JOB_2_ID.toLowerCase(),
          makeJobRow({
            id: JOB_2_ID,
            created_by: CREATOR_NO_DATASET_ID,
            status: "failed",
            error_code: "gave_up",
          }),
        );
      }
      return defaultCancel();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook1 = mountJob(JOB_1_ID);
    await advanceTimers(0);
    clickCancelTwice();
    await advanceTimers(0);
    expect(panelText()).toContain("Found 87 of 93 locations");
    expect(panelText()).not.toContain("Cancelled");
    expect(hook1.result.current.job?.status).toBe("succeeded");
    expect(state.savedLocations).toEqual(SAVED_LOCATIONS);
    expect(state.locationWrites).toEqual([]);
    expect(queryClient.getQueryData(keys.foundKey)).toEqual(SAVED_LOCATIONS);
    hook1.unmount();

    const failedStart = makeRunningRow({
      id: JOB_2_ID,
      created_by: CREATOR_NO_DATASET_ID,
      dataset_id: DATASET_A_ID,
    });
    state.rows.set(JOB_2_ID.toLowerCase(), failedStart);
    const hook2 = mountJob(JOB_2_ID);
    await advanceTimers(0);
    clickCancelTwice();
    await advanceTimers(0);
    expect(hook2.result.current.job?.status).toBe("failed");
    expect(state.savedLocations).toEqual(SAVED_LOCATIONS);
    expect(state.locationWrites).toEqual([]);
    expect(queryClient.getQueryData(keys.foundKey)).toEqual(SAVED_LOCATIONS);
    expect(onError).not.toHaveBeenCalled();
    hook2.unmount();
  });

  it("rejects delayed pre-cancel polls and confirms with a fresh post-cancel read", async () => {
    const delayedPoll = makeDeferred<JobReply>();
    let readCount = 0;
    const { state, onError, activateUser, mountJob } = createCancelTestContext({
      abortRejects: false,
    });
    state.onById = ({ defaultRead }) => {
      readCount += 1;
      return readCount === 2 ? delayedPoll.promise : defaultRead();
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    await advanceTimers(2_000);
    expect(readCount).toBe(2);
    expect(state.byIdSignals[1]?.aborted).toBe(false);

    clickCancelTwice();
    await advanceTimers(0);
    expect(state.byIdSignals[1]?.aborted).toBe(true);
    expect(readCount).toBe(3);
    expect(panelText()).toContain("Cancelled.");

    await settleDeferred(delayedPoll, {
      kind: "rows",
      rows: [
        makeRunningRow({
          id: JOB_1_ID,
          created_by: CREATOR_NO_DATASET_ID,
          progress_current: 7,
          progress_total: 10,
        }),
      ],
    });
    expect(panelText()).toContain("Cancelled.");
    expect(hook.result.current.job?.status).toBe("cancelled");
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("shows refusal feedback, keeps polling, and restores cancel for a visible viewer", async () => {
    const freshReadGate = makeDeferred<JobReply>();
    let reads = 0;
    const { state, queryClient, onError, activateUser, mountJob } =
      createCancelTestContext();
    const { keys } = setupDatasetInvalidationTracking({
      queryClient,
      datasetId: DATASET_A_ID,
    });
    state.onById = ({ defaultRead }) => {
      reads += 1;
      return reads === 2 ? freshReadGate.promise : defaultRead();
    };

    await activateUser({ userId: DATASET_VIEWER_ID });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(cancelButton()).not.toBeNull();

    clickCancelTwice();
    await advanceTimers(0);
    expect(cancelButton()).toBeNull();
    expect(panelText()).not.toContain("You do not have permission");

    await settleDeferred(freshReadGate, {
      kind: "rows",
      rows: [state.rows.get(JOB_1_ID.toLowerCase())!],
    });
    expect(panelText()).toContain("You do not have permission");
    expect(hook.result.current.isActive).toBe(true);
    expect(cancelButton()).not.toBeNull();

    await advanceTimers(2_000);
    expect(reads).toBeGreaterThanOrEqual(3);
    expect(panelText()).toContain("You do not have permission");
    expect(state.savedLocations).toEqual(SAVED_LOCATIONS);
    expect(state.locationWrites).toEqual([]);
    expect(queryClient.getQueryData(keys.foundKey)).toEqual(SAVED_LOCATIONS);
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });

  it("silently removes panel entry and stops timers for removed creator and deleted row", async () => {
    const removedRow = makeRunningRow({
      id: JOB_1_ID,
      created_by: REMOVED_CREATOR_ID,
      dataset_id: DATASET_A_ID,
    });
    const ctx1 = createCancelTestContext({ initialRow: removedRow });
    const scope1 = await ctx1.activateUser({ userId: REMOVED_CREATOR_ID });
    const hook1 = ctx1.mountJob(JOB_1_ID);
    await advanceTimers(0);
    const refusalRead = makeDeferred<JobReply>();
    ctx1.state.onById = ({ defaultRead }) => {
      return refusalRead.promise.then(() => {
        return defaultRead();
      });
    };
    ctx1.state.members.delete(REMOVED_CREATOR_ID);

    clickCancelTwice();
    await advanceTimers(0);
    const sawRefusal = panelText().includes("You do not have permission");
    await settleDeferred(refusalRead, { kind: "rows", rows: [] });
    await advanceTimers(1);
    expect(sawRefusal).toBe(false);
    expect(panelText()).toBe("");
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    expect(WatchedBackgroundJobsStore.get(scope1, JOB_1_ID)).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    expect(ctx1.onError).not.toHaveBeenCalled();
    hook1.unmount();

    resetAllJobTestSingletons();
    const ctx2 = createCancelTestContext();
    const scope2 = await ctx2.activateUser({ userId: CREATOR_NO_DATASET_ID });
    const hook2 = ctx2.mountJob(JOB_1_ID);
    await advanceTimers(0);
    ctx2.state.rows.delete(JOB_1_ID.toLowerCase());

    clickCancelTwice();
    await advanceTimers(1);
    expect(panelText()).toBe("");
    expect(JobProgressStore.getAllJobs()).toEqual([]);
    expect(WatchedBackgroundJobsStore.get(scope2, JOB_1_ID)).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    expect(ctx2.onError).not.toHaveBeenCalled();
    hook2.unmount();
  });
});
