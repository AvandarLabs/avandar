/*
 * Unit tests for ownership fencing and desktop IPC safety in `JobTransport`:
 * A->B and A->signedOut->A across platform, session, fetch, refresh, and retry
 * boundaries, plus bounded desktop IPC listeners, missing bridge, and replies.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import {
  configureDesktopTransport,
  configureWebTransport,
  initWebSession,
  JOB_1_ID,
  makeDeferred,
  makeFakeSession,
  readReadyTicket,
  USER_A_ID,
  USER_B_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import { JobUnavailableError } from "$/ServerApiClient/JobUnavailableError.ts";
import { JobWakeError } from "$/ServerApiClient/JobWakeError.ts";
import { ServerApiSessionRefresher } from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { Session } from "@supabase/supabase-js";

const { fakeAuth } = vi.hoisted(() => {
  return { fakeAuth: { getSession: vi.fn(), refreshSession: vi.fn() } };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { auth: fakeAuth };
      },
    },
  };
});

describe("JobTransport fencing and desktop IPC safety", () => {
  beforeEach(() => {
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
    vi.restoreAllMocks();
  });

  it("resumes pending platform check when unchanged and fails stale on A->signedOut->A", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));
    const ticketA1 = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    const okWait = makeDeferred<"web">();
    configureWebTransport(fetchImpl, () => {
      return okWait.promise;
    });
    const okPending = JobTransport.wake(ticketA1);
    okWait.resolve("web");
    expect(await okPending).toBeNull();

    const staleWait = makeDeferred<"web">();
    configureWebTransport(fetchImpl, () => {
      return staleWait.promise;
    });
    const stalePending = JobTransport.wake(ticketA1);
    JobSession.observe("SIGNED_OUT", undefined);
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    staleWait.resolve("web");
    await expect(stalePending).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "stale",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("drops stale work across session read, in-flight fetch, and live-session retry checks", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi.fn<typeof fetch>();
    const ticketA = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    const sessionGate = makeDeferred<{
      data: { session: Session | null };
      error: null;
    }>();
    fakeAuth.getSession.mockReturnValueOnce(sessionGate.promise);
    const pendingSession = JobTransport.wake(ticketA);
    await Promise.resolve();
    sessionRef.current = makeFakeSession(USER_B_ID, "b-tok");
    JobSession.observe("SIGNED_IN", USER_B_ID);
    await JobSession.recheck();
    sessionGate.resolve({
      data: { session: makeFakeSession(USER_A_ID, "a-old") },
      error: null,
    });
    await expect(pendingSession).rejects.toMatchObject({ reason: "stale" });

    const fetchGate = makeDeferred<Response>();
    fetchImpl.mockReturnValueOnce(fetchGate.promise);
    const pendingFetch = JobTransport.wake(readReadyTicket());
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });
    JobSession.observe("SIGNED_OUT", undefined);
    fetchGate.resolve(new Response(null, { status: 204 }));
    await expect(pendingFetch).rejects.toMatchObject({ reason: "stale" });

    const ticketRetry = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    const onExpired = vi.fn();
    ServerApiSessionRefresher.setOnExpired(onExpired);
    fetchImpl.mockReset();
    fetchImpl.mockResolvedValueOnce(new Response(null, { status: 401 }));
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_B_ID, "b-tok");
      return {
        data: { session: makeFakeSession(USER_A_ID, "a-fresh") },
        error: null,
      };
    });
    await expect(JobTransport.wake(ticketRetry)).rejects.toMatchObject({
      reason: "stale",
    });
    expect(onExpired).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("aborts desktop IPC listener on session switch, suspends on missing bridge, and rejects forged replies", async () => {
    let bridgeAvailable = true;
    const observedSignals: AbortSignal[] = [];
    const ipcGate = makeDeferred<JobReply>();
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return bridgeAvailable;
      },
      callIpcExecute: (_req, sig) => {
        if (sig) {
          observedSignals.push(sig);
        }
        return ipcGate.promise;
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();

    const pending = JobTransport.wake(readReadyTicket());
    await Promise.resolve();
    JobSession.observe("SIGNED_OUT", undefined);
    expect(observedSignals[0]?.aborted).toBe(true);
    ipcGate.resolve({ kind: "accepted", status: 204, data: null });
    await expect(pending).rejects.toMatchObject({ reason: "stale" });

    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket2 = readReadyTicket();
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return bridgeAvailable;
      },
      callIpcExecute: async (req) => {
        return req.op.kind === "wake"
          ? { kind: "rpcAccepted", data: null }
          : { kind: "accepted", status: 204, data: null };
      },
    });
    await expect(JobTransport.wake(ticket2)).rejects.toBeInstanceOf(
      JobWakeError,
    );
    expect(
      await JobTransport.execute({ kind: "byId", jobId: JOB_1_ID }, ticket2),
    ).toEqual({ kind: "failure", reason: "invalid", status: 0, data: null });

    bridgeAvailable = false;
    await expect(JobTransport.wake(ticket2)).rejects.toBeInstanceOf(
      JobUnavailableError,
    );
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });

  it("does not arm a recovery timer when suspend fires during desktop IPC with no active consumer", async () => {
    vi.useFakeTimers();
    const callDesktopSession = vi.fn(async () => {
      return {
        kind: "session" as const,
        owner: { userId: USER_A_ID, generation: 1 },
        mode: "online" as const,
        expiresAt: Date.now() + 60_000,
      };
    });
    const ipcGate = makeDeferred<JobReply>();
    let ipcSignal: AbortSignal | undefined;
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callDesktopSession,
      callIpcExecute: (_req, sig) => {
        ipcSignal = sig;
        return ipcGate.promise;
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket = readReadyTicket();
    expect(callDesktopSession).toHaveBeenCalledTimes(1);

    const pending = JobTransport.wake(ticket);
    await vi.advanceTimersByTimeAsync(0);
    expect(ipcSignal?.aborted).toBe(false);
    expect(vi.getTimerCount()).toBe(1);

    JobSession.suspend(ticket);
    expect(ipcSignal?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(1);

    await vi.advanceTimersByTimeAsync(30_000);
    expect(callDesktopSession).toHaveBeenCalledTimes(1);

    ipcGate.resolve({ kind: "accepted", status: 204, data: null });
    await expect(pending).rejects.toMatchObject({ reason: "stale" });
    expect(vi.getTimerCount()).toBe(0);
  });
});
