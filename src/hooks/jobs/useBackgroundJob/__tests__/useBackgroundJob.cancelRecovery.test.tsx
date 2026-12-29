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
import { act } from "@/test-utils";
import {
  cancelButton,
  clickCancelTwice,
  createCancelTestContext,
  CREATOR_NO_DATASET_ID,
  panelText,
} from "./useBackgroundJob.cancel.fixtures";
import {
  advanceTimers,
  DATASET_A_ID,
  JOB_1_ID,
  makeDeferred,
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
    expect(panelText()).toContain("Could not cancel");
    expect(panelText()).not.toContain("Cancelling…");
    expect(cancelButton()).toBeNull();
    expect(hook.result.current.isActive).toBe(true);

    await settleDeferred(freshRead, {
      kind: "rows",
      rows: [state.rows.get(JOB_1_ID.toLowerCase())!],
    });
    expect(cancelButton()).not.toBeNull();
    expect(state.savedLocations).toEqual(SAVED_LOCATIONS);
    expect(state.locationWrites).toEqual([]);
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
    expect(panelText()).not.toContain("You do not have permission");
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
    expect(panelText()).toContain("Progress could not be updated.");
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
});
