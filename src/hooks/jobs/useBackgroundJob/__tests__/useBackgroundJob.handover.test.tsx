/**
 * Initial-fetch handover poll recovery, stale `signalRef` protection, and
 * revision/incarnation supersession abort tests for `useBackgroundJobRead`.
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
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import {
  advanceTimers,
  configureWebJobTransport,
  createJobTestContext,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  makeJobRow,
  makeRunningRow,
  resetAllJobTestSingletons,
  rowsReply,
  settleDeferred,
  USER_A_ID,
} from "./useBackgroundJob.fixtures";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";

describe("useBackgroundJob handover and supersession hardening", () => {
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

  it("keeps handover polling alive when initial fetch cancels", async () => {
    const fetch1 = makeDeferred<JobReply>();
    let call = 0;
    let phase: "pending" | "running" | "done" = "pending";
    const { onError, harness, wrapper } = createJobTestContext({
      abortRejects: false,
      initialById: () => {
        call += 1;
        if (call === 1) {
          return fetch1.promise;
        }
        return rowsReply(
          phase === "done"
            ? makeJobRow({ status: "succeeded" })
            : makeRunningRow({ progress_current: call }),
        );
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    WatchedBackgroundJobsStore.follow(scope, JOB_1_ID);
    WatchedBackgroundJobsStore.claim(scope, JOB_1_ID, "owner");
    WatchedBackgroundJobsStore.claim(scope, JOB_1_ID, "standby");

    const standby = renderHook(
      () => {
        return useBackgroundJobRead(scope, JOB_1_ID, "standby");
      },
      { wrapper },
    );
    const owner = renderHook(
      () => {
        return useBackgroundJobRead(scope, JOB_1_ID, "owner");
      },
      { wrapper },
    );
    await advanceTimers(0);
    expect(harness.getById).toHaveBeenCalledTimes(1);

    phase = "running";
    act(() => {
      WatchedBackgroundJobsStore.release(scope, JOB_1_ID, "owner");
    });
    await advanceTimers(0);
    expect(harness.byIdSignals[0]?.aborted).toBe(true);
    expect(harness.getById).toHaveBeenCalledTimes(2);
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.lastRow?.progressCurrent,
    ).toBe(2);

    await advanceTimers(2_000);
    expect(harness.getById).toHaveBeenCalledTimes(3);
    phase = "done";
    await advanceTimers(2_000);
    expect(harness.getById).toHaveBeenCalledTimes(4);
    expect(WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.status).toBe(
      "settled",
    );
    await settleDeferred(fetch1, rowsReply(makeRunningRow()));
    expect(onError).not.toHaveBeenCalled();
    standby.unmount();
    owner.unmount();
  });

  it("keeps Fetch #2 live when old signalRef is already aborted", async () => {
    const stale1 = makeDeferred<JobReply>();
    const live2 = makeDeferred<JobReply>();
    let call = 0;
    const { queryClient, onError, harness, wrapper } = createJobTestContext({
      abortRejects: false,
      initialById: () => {
        call += 1;
        return call === 1 ? stale1.promise : live2.promise;
      },
    });
    const scope = await harness.activateUser({ userId: USER_A_ID });
    const key2 = BackgroundJobKeys.byId(scope, JOB_2_ID);
    WatchedBackgroundJobsStore.follow(scope, JOB_2_ID);
    WatchedBackgroundJobsStore.claim(scope, JOB_2_ID, "owner-2");
    WatchedBackgroundJobsStore.claim(scope, JOB_2_ID, "standby-2");

    const standby2 = renderHook(
      () => {
        return useBackgroundJobRead(scope, JOB_2_ID, "standby-2");
      },
      { wrapper },
    );
    const owner2 = renderHook(
      () => {
        return useBackgroundJobRead(scope, JOB_2_ID, "owner-2");
      },
      { wrapper },
    );
    await advanceTimers(0);
    const signal1 = harness.byIdSignals[0];
    expect(signal1?.aborted).toBe(false);

    await act(async () => {
      await queryClient.cancelQueries({ queryKey: key2, exact: true });
      WatchedBackgroundJobsStore.release(scope, JOB_2_ID, "owner-2");
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(signal1?.aborted).toBe(true);
    const signal2 = harness.byIdSignals[1];
    expect(signal2?.aborted).toBe(false);

    owner2.unmount();
    await advanceTimers(0);
    expect(signal2?.aborted).toBe(false);
    await settleDeferred(
      live2,
      rowsReply(makeRunningRow({ id: JOB_2_ID, progress_current: 9 })),
    );
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_2_ID)?.lastRow?.progressCurrent,
    ).toBe(9);
    await settleDeferred(stale1, rowsReply(makeRunningRow({ id: JOB_2_ID })));
    expect(onError).not.toHaveBeenCalled();
    standby2.unmount();
  });

  it("aborts hung reads on revision or incarnation supersession", async () => {
    const webSignals: Array<AbortSignal | undefined> = [];
    const hungWeb = makeDeferred<Response>();
    const { onError, mountJob } = createJobTestContext();
    configureWebJobTransport({
      userId: USER_A_ID,
      onFetch: (signal) => {
        webSignals.push(signal);
        if (webSignals.length === 1) {
          return hungWeb.promise;
        }
        const body = JSON.stringify([makeRunningRow({ progress_current: 5 })]);
        return Promise.resolve(
          new Response(body, {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        );
      },
    });
    await act(async () => {
      JobSession.observe("SIGNED_IN", USER_A_ID);
      await JobSession.recheck();
    });
    const hook = mountJob(JOB_1_ID);
    await advanceTimers(0);
    expect(webSignals).toHaveLength(1);
    expect(webSignals[0]?.aborted).toBe(false);

    await act(async () => {
      const snap = JobSession.getSnapshot();
      if (!snap.scope) {
        throw new Error("Expected web JobSession scope");
      }
      JobSession.suspend({ scope: snap.scope, revision: snap.revision });
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(webSignals[0]?.aborted).toBe(true);
    expect(webSignals).toHaveLength(2);
    expect(hook.result.current.job?.progressCurrent).toBe(5);
    await settleDeferred(hungWeb, new Response("[]", { status: 200 }));
    hook.unmount();

    resetAllJobTestSingletons();
    const hungInc = makeDeferred<JobReply>();
    let incCalls = 0;
    const desktopCtx = createJobTestContext({
      initialById: () => {
        incCalls += 1;
        return incCalls === 1
          ? hungInc.promise
          : rowsReply(makeRunningRow({ progress_current: 6 }));
      },
    });
    const scope = await desktopCtx.harness.activateUser({ userId: USER_A_ID });
    WatchedBackgroundJobsStore.follow(scope, JOB_1_ID);
    WatchedBackgroundJobsStore.claim(scope, JOB_1_ID, "inc-owner");
    const incHook = renderHook(
      () => {
        return useBackgroundJobRead(scope, JOB_1_ID, "inc-owner");
      },
      { wrapper: desktopCtx.wrapper },
    );
    await advanceTimers(0);
    expect(desktopCtx.harness.byIdSignals[0]?.aborted).toBe(false);
    act(() => {
      WatchedBackgroundJobsStore.release(scope, JOB_1_ID, "inc-owner");
      WatchedBackgroundJobsStore.claim(scope, JOB_1_ID, "inc-owner");
    });
    await advanceTimers(0);
    expect(desktopCtx.harness.byIdSignals[0]?.aborted).toBe(true);
    expect(incCalls).toBe(2);
    expect(
      WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.lastRow?.progressCurrent,
    ).toBe(6);
    expect(onError).not.toHaveBeenCalled();
    expect(desktopCtx.onError).not.toHaveBeenCalled();
    incHook.unmount();
  });
});
