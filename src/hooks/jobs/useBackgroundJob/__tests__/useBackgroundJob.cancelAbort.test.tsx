/**
 * Cancel attempt `AbortSignal` ownership, stale 401 refresh/suspend fencing,
 * and owner handover abort tests for `useBackgroundJob` and
 * `useCancelBackgroundJob`.
 */
import { AuthApiError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeAuth = vi.hoisted(() => {
  return { getSession: vi.fn(), refreshSession: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase call");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail, auth: fakeAuth };
      },
    },
  };
});

import { ServerApiSessionRefresher } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { useCancelBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useCancelBackgroundJob";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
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
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  settleDeferred,
} from "./useBackgroundJob.fixtures";
import {
  configureWebAbortTransport,
  makeWebAbortSession,
} from "./useBackgroundJob.webAbort.fixtures";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { Session } from "@supabase/supabase-js";

function _setupWebCancelTransport(options: {
  getRow: () => ReturnType<typeof makeJobRow>;
  getWebSession?: () => Promise<{
    data: { session: Session | null };
    error: null;
  }>;
  onCancelFetch: () => Promise<Response>;
}): {
  attemptSignals: Array<AbortSignal | undefined>;
  cancelCount: () => number;
} {
  const attemptSignals: Array<AbortSignal | undefined> = [];
  let cancelCalls = 0;
  configureWebAbortTransport({
    userId: CREATOR_NO_DATASET_ID,
    waitForPlatform: async (signal) => {
      attemptSignals.push(signal);
      return "web";
    },
    getWebSession: options.getWebSession,
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.includes("/rpc/rpc_background_jobs__cancel")) {
        cancelCalls += 1;
        return options.onCancelFetch();
      }
      if (url.includes("/functions/v1/jobs/wake")) {
        return new Response(null, { status: 204 });
      }
      return new Response(JSON.stringify([options.getRow()]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });
  return {
    attemptSignals,
    cancelCount: () => {
      return cancelCalls;
    },
  };
}

describe("useBackgroundJob cancel attempt abort and handover", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);
    resetAllJobTestSingletons();
    ServerApiSessionRefresher.setOnExpired(undefined);
    vi.resetAllMocks();
  });

  afterEach(() => {
    resetAllJobTestSingletons();
    ServerApiSessionRefresher.setOnExpired(undefined);
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each(["terminal", "retire", "unmount", "retarget"] as const)(
    "aborts cancel during 401 refresh on %s",
    async (trigger) => {
      const probeGate = makeDeferred<{
        data: { session: Session | null };
        error: AuthApiError | null;
      }>();
      const onExpired = vi.fn();
      ServerApiSessionRefresher.setOnExpired(onExpired);
      fakeAuth.getSession.mockReturnValueOnce(probeGate.promise);
      let currentRow = makeRunningRow({
        created_by: CREATOR_NO_DATASET_ID,
        progress_current: 2,
      });
      const { onError, wrapper, mountJob } = createCancelTestContext();
      const { attemptSignals, cancelCount } = _setupWebCancelTransport({
        getRow: () => {
          return currentRow;
        },
        onCancelFetch: async () => {
          return new Response(null, { status: 401 });
        },
      });
      await act(async () => {
        JobSession.observe("SIGNED_IN", CREATOR_NO_DATASET_ID);
        await JobSession.recheck();
      });
      const scope = JobSession.getSnapshot().scope!;
      const ownerHook = mountJob(JOB_1_ID, { showPanel: false });
      const callerHook = renderHook(
        (props: { jobId: BackgroundJob.Id }) => {
          return useCancelBackgroundJob({
            scope,
            jobId: props.jobId,
            reconcile: vi.fn(),
          });
        },
        { wrapper, initialProps: { jobId: JOB_1_ID } },
      );
      await advanceTimers(0);

      const settleSpy = vi.spyOn(WatchedBackgroundJobsStore, "settleCancel");
      const suspendSpy = vi.spyOn(JobSession, "suspend");
      attemptSignals.length = 0;
      act(() => {
        callerHook.result.current!();
      });
      await advanceTimers(0);
      const cancelSignal = attemptSignals[0];
      expect(cancelCount()).toBe(1);
      expect(cancelSignal?.aborted).toBe(false);
      expect(fakeAuth.getSession).toHaveBeenCalledTimes(1);

      if (trigger === "terminal") {
        currentRow = makeJobRow({
          created_by: CREATOR_NO_DATASET_ID,
          status: "succeeded",
        });
        await advanceTimers(2_000);
      } else if (trigger === "retire") {
        act(() => {
          WatchedBackgroundJobsStore.retire(scope, JOB_1_ID);
        });
      } else if (trigger === "unmount") {
        callerHook.unmount();
      } else {
        callerHook.rerender({ jobId: JOB_2_ID });
      }

      expect(cancelSignal?.aborted).toBe(true);
      await act(async () => {
        probeGate.resolve({
          data: { session: null },
          error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
        });
        await vi.advanceTimersByTimeAsync(0);
      });

      expect(cancelCount()).toBe(1);
      expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
      expect(onExpired).not.toHaveBeenCalled();
      expect(settleSpy).not.toHaveBeenCalled();
      expect(suspendSpy).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      callerHook.unmount();
      ownerHook.unmount();
    },
  );

  it("aborts cancel in delayed preflight on unmount without sending cancel RPC", async () => {
    const preflightGate = makeDeferred<{
      data: { session: Session | null };
      error: null;
    }>();
    const { onError, wrapper, mountJob } = createCancelTestContext();
    const row = makeRunningRow({ created_by: CREATOR_NO_DATASET_ID });
    const liveSession = makeWebAbortSession({
      userId: CREATOR_NO_DATASET_ID,
      token: "tok-1",
    });
    let sessionCalls = 0;
    const { cancelCount } = _setupWebCancelTransport({
      getRow: () => {
        return row;
      },
      getWebSession: () => {
        sessionCalls += 1;
        return sessionCalls === 2
          ? preflightGate.promise
          : Promise.resolve({ data: { session: liveSession }, error: null });
      },
      onCancelFetch: async () => {
        return new Response(null, { status: 204 });
      },
    });
    await act(async () => {
      JobSession.observe("SIGNED_IN", CREATOR_NO_DATASET_ID);
      await JobSession.recheck();
    });
    const scope = JobSession.getSnapshot().scope!;
    const ownerHook = mountJob(JOB_1_ID, { showPanel: false });
    const callerHook = renderHook(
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
      callerHook.result.current!();
    });
    await advanceTimers(0);
    expect(sessionCalls).toBe(2);

    callerHook.unmount();
    await act(async () => {
      preflightGate.resolve({ data: { session: liveSession }, error: null });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(cancelCount()).toBe(0);
    expect(onError).not.toHaveBeenCalled();
    ownerHook.unmount();
  });

  it("aborts Owner #1 cancel signal on handover and reconciles once via Owner #2", async () => {
    const cancelGate = makeDeferred<JobReply>();
    const cancelSignals: Array<AbortSignal | undefined> = [];
    const { state, onError, activateUser, mountJob } =
      createCancelTestContext();
    state.onCancel = ({ signal, defaultCancel }) => {
      cancelSignals.push(signal);
      defaultCancel();
      return cancelGate.promise;
    };

    await activateUser({ userId: CREATOR_NO_DATASET_ID });
    const owner1 = mountJob(JOB_1_ID, { showPanel: true });
    const owner2 = mountJob(JOB_1_ID, { showPanel: false });
    await advanceTimers(0);

    clickCancelTwice();
    await advanceTimers(0);
    expect(state.cancelCalls).toHaveLength(1);
    expect(cancelSignals[0]?.aborted).toBe(false);

    const byIdBefore = state.executedOps.filter((op) => {
      return op === "byId";
    }).length;
    owner1.unmount();
    expect(cancelSignals[0]?.aborted).toBe(true);

    await advanceTimers(0);
    expect(state.cancelCalls).toHaveLength(1);
    const byIdAfter = state.executedOps.filter((op) => {
      return op === "byId";
    }).length;
    expect(byIdAfter - byIdBefore).toBe(1);
    expect(owner2.result.current.job?.status).toBe("cancelled");
    expect(panelText()).toBe("");

    await settleDeferred(cancelGate, { kind: "rpcAccepted", data: null });
    expect(onError).not.toHaveBeenCalled();
    owner2.unmount();
  });
});
