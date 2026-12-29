/**
 * Wake `AbortSignal` ownership and stale refresh/suspend fencing tests for
 * `useBackgroundJob` across terminal rows, retirement, and unmount/teardown.
 */
import { AuthApiError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeAuth = vi.hoisted(() => {
  return { getSession: vi.fn(), refreshSession: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase read");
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
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act } from "@/test-utils";
import {
  advanceTimers,
  createJobTestContext,
  JOB_1_ID,
  makeDeferred,
  makeJobRow,
  resetAllJobTestSingletons,
  rowsReply,
  USER_A_ID,
} from "./useBackgroundJob.fixtures";
import { configureWebAbortTransport } from "./useBackgroundJob.webAbort.fixtures";
import type { Platform } from "$/platform/types/Platform.types";
import type { Session } from "@supabase/supabase-js";

function _setupWebWakeHarness(options: {
  getRow: () => ReturnType<typeof makeJobRow>;
  waitForPlatform?: (signal?: AbortSignal) => Promise<Platform>;
  onWakeFetch: (signal: AbortSignal | undefined) => Promise<Response>;
}): { wakeSignals: Array<AbortSignal | undefined> } {
  const wakeSignals: Array<AbortSignal | undefined> = [];
  configureWebAbortTransport({
    userId: USER_A_ID,
    waitForPlatform: options.waitForPlatform,
    fetchImpl: async (input, init) => {
      if (String(input).includes("/functions/v1/jobs/wake")) {
        wakeSignals.push(init?.signal ?? undefined);
        return options.onWakeFetch(init?.signal ?? undefined);
      }
      return new Response(JSON.stringify([options.getRow()]), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });
  return { wakeSignals };
}

describe("useBackgroundJob wake attempt abort and fencing", () => {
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

  it.each(["terminal", "retire", "unmount"] as const)(
    "aborts wake in delayed preflight on %s without sending wake or suspending",
    async (trigger) => {
      const wakePreflight = makeDeferred<Platform>();
      let currentRow = makeJobRow({ status: "queued", heartbeat_at: null });
      let waitCalls = 0;
      const preflightSignals: Array<AbortSignal | undefined> = [];
      const { onError, mountJob } = createJobTestContext();
      const { wakeSignals } = _setupWebWakeHarness({
        getRow: () => {
          return currentRow;
        },
        waitForPlatform: (signal) => {
          waitCalls += 1;
          if (waitCalls === 2) {
            preflightSignals.push(signal);
            return wakePreflight.promise;
          }
          return Promise.resolve("web");
        },
        onWakeFetch: async () => {
          return new Response(null, { status: 204 });
        },
      });
      const suspendSpy = vi.spyOn(JobSession, "suspend");
      await act(async () => {
        JobSession.observe("SIGNED_IN", USER_A_ID);
        await JobSession.recheck();
      });
      const scope = JobSession.getSnapshot().scope!;
      const hook = mountJob(JOB_1_ID);

      await advanceTimers(0);
      expect(preflightSignals).toHaveLength(1);
      expect(preflightSignals[0]?.aborted).toBe(false);

      if (trigger === "terminal") {
        currentRow = makeJobRow({ status: "succeeded" });
        await advanceTimers(2_000);
      } else if (trigger === "retire") {
        act(() => {
          WatchedBackgroundJobsStore.retire(scope, JOB_1_ID);
        });
      } else {
        hook.unmount();
      }

      expect(preflightSignals[0]?.aborted).toBe(true);
      await act(async () => {
        wakePreflight.resolve("web");
        await vi.advanceTimersByTimeAsync(0);
      });

      expect(wakeSignals).toHaveLength(0);
      expect(suspendSpy).not.toHaveBeenCalled();
      expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
      expect(
        WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.wakeInFlight ?? false,
      ).toBe(false);
      expect(onError).not.toHaveBeenCalled();
      hook.unmount();
    },
  );

  it.each(["terminal", "retire", "unmount"] as const)(
    "aborts wake during 401 refresh pre-probe on %s",
    async (trigger) => {
      const probeGate = makeDeferred<{
        data: { session: Session | null };
        error: AuthApiError | null;
      }>();
      const onExpired = vi.fn();
      ServerApiSessionRefresher.setOnExpired(onExpired);
      fakeAuth.getSession.mockReturnValueOnce(probeGate.promise);
      let currentRow = makeJobRow({ status: "queued", heartbeat_at: null });
      let waitCalls = 0;
      const attemptSignals: Array<AbortSignal | undefined> = [];
      const { onError, mountJob } = createJobTestContext();
      const { wakeSignals } = _setupWebWakeHarness({
        getRow: () => {
          return currentRow;
        },
        waitForPlatform: (signal) => {
          waitCalls += 1;
          if (waitCalls === 2) {
            attemptSignals.push(signal);
          }
          return Promise.resolve("web");
        },
        onWakeFetch: async () => {
          return new Response(null, { status: 401 });
        },
      });
      const suspendSpy = vi.spyOn(JobSession, "suspend");
      await act(async () => {
        JobSession.observe("SIGNED_IN", USER_A_ID);
        await JobSession.recheck();
      });
      const scope = JobSession.getSnapshot().scope!;
      const hook = mountJob(JOB_1_ID);

      await advanceTimers(0);
      expect(wakeSignals).toHaveLength(1);
      expect(attemptSignals[0]?.aborted).toBe(false);
      expect(fakeAuth.getSession).toHaveBeenCalledTimes(1);

      if (trigger === "terminal") {
        currentRow = makeJobRow({ status: "succeeded" });
        await advanceTimers(2_000);
      } else if (trigger === "retire") {
        act(() => {
          WatchedBackgroundJobsStore.retire(scope, JOB_1_ID);
        });
      } else {
        hook.unmount();
      }

      expect(attemptSignals[0]?.aborted).toBe(true);
      await act(async () => {
        probeGate.resolve({
          data: { session: null },
          error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
        });
        await vi.advanceTimersByTimeAsync(0);
      });

      expect(wakeSignals).toHaveLength(1);
      expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
      expect(onExpired).not.toHaveBeenCalled();
      expect(suspendSpy).not.toHaveBeenCalled();
      expect(
        WatchedBackgroundJobsStore.get(scope, JOB_1_ID)?.wakeInFlight ?? false,
      ).toBe(false);
      expect(onError).not.toHaveBeenCalled();
      hook.unmount();
    },
  );

  it("keeps an in-flight wake live across subsequent active polls", async () => {
    const wakeGate = makeDeferred<{
      kind: "accepted";
      status: 204;
      data: null;
    }>();
    const wakeSignals: Array<AbortSignal | undefined> = [];
    const { onError, harness, mountJob } = createJobTestContext({
      initialById: () => {
        return rowsReply(makeJobRow({ status: "queued", heartbeat_at: null }));
      },
      initialWake: ({ signal }) => {
        wakeSignals.push(signal);
        return wakeGate.promise;
      },
    });
    await harness.activateUser({ userId: USER_A_ID });
    const hook = mountJob(JOB_1_ID);

    await advanceTimers(0);
    expect(wakeSignals).toHaveLength(1);
    expect(wakeSignals[0]?.aborted).toBe(false);

    await advanceTimers(2_000);
    expect(harness.getById).toHaveBeenCalledTimes(2);
    expect(wakeSignals[0]?.aborted).toBe(false);

    await act(async () => {
      wakeGate.resolve({ kind: "accepted", status: 204, data: null });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(onError).not.toHaveBeenCalled();
    hook.unmount();
  });
});
