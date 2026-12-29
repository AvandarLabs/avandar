/*
 * Regression tests for refresh expiry handling, concurrent distinct rejected
 * bearers, malformed auth replies, offline/platform/abort fences at send,
 * retry, and publication boundaries, and case-insensitive byId matching.
 */

import { AuthApiError, type Session } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import {
  configureDesktopTransport,
  configureWebTransport,
  initWebSession,
  JOB_1_ID,
  makeDeferred,
  makeFakeJobRow,
  makeFakeSession,
  readReadyTicket,
  USER_A_ID,
  USER_B_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import {
  JobTransport,
  JobUnavailableError,
} from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import { ServerApiSessionRefresher } from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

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

describe("JobTransport and refresher hardening regressions", () => {
  beforeEach(() => {
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
    vi.resetAllMocks();
  });

  afterEach(() => {
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
    vi.restoreAllMocks();
  });

  it("fires expiry once on definitive getSession rejection and converges suspended recovery to signedOut", async () => {
    const sessionRef = { current: null as Session | null };
    const onExpired = vi.fn();
    ServerApiSessionRefresher.setOnExpired(onExpired);
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl: vi.fn<typeof fetch>(),
    });

    fakeAuth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
    });
    expect(
      await ServerApiSessionRefresher.refreshForJobs(ticket, {
        rejectedAccessToken: "test-old",
      }),
    ).toBeUndefined();
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();

    JobSession.suspend(ticket);
    sessionRef.current = null;
    fakeAuth.refreshSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });
    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("signedOut");
    expect(onExpired).toHaveBeenCalledTimes(2);
  });

  it("never returns a caller's own rejected bearer when distinct rejected tokens overlap", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl: vi.fn<typeof fetch>(),
    });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-2");
    const refreshGate = makeDeferred();
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      await refreshGate.promise;
      sessionRef.current = makeFakeSession(USER_A_ID, "tok-3");
      return { data: { session: sessionRef.current }, error: null };
    });

    const caller1 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-1",
    });
    const caller2 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-2",
    });
    refreshGate.resolve();

    const [session1, session2] = await Promise.all([caller1, caller2]);
    expect(session1?.access_token).toBe("tok-2");
    expect(session2?.access_token).toBe("tok-3");
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("skips expiry notification when live SDK session already belongs to another account", async () => {
    const sessionRef = { current: null as Session | null };
    const onExpired = vi.fn();
    ServerApiSessionRefresher.setOnExpired(onExpired);
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl: vi.fn<typeof fetch>(),
    });
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_B_ID, "b-tok");
      return {
        data: { session: null },
        error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
      };
    });
    expect(
      await ServerApiSessionRefresher.refreshForJobs(ticket, {
        rejectedAccessToken: "test-old",
      }),
    ).toBeUndefined();
    expect(onExpired).not.toHaveBeenCalled();
  });

  it("suspends current owner without leaking errors on malformed getSession, refreshSession, and blank retry token", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const ticket1 = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    fakeAuth.getSession.mockResolvedValueOnce(null);
    await expect(JobTransport.wake(ticket1)).rejects.toBeInstanceOf(
      JobUnavailableError,
    );
    expect(JobSession.getSnapshot().state).toBe("suspended");

    JobSession.__resetForTests();
    const ticket2 = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    fakeAuth.refreshSession.mockResolvedValueOnce({
      data: { session: { user: { id: USER_A_ID }, access_token: 42 } },
      error: null,
    });
    await expect(JobTransport.wake(ticket2)).rejects.toMatchObject({
      name: "SessionExpiredError",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");

    JobSession.__resetForTests();
    const ticket3 = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "   ");
      return {
        data: { session: makeFakeSession(USER_A_ID, "fresh-unused") },
        error: null,
      };
    });
    await expect(JobTransport.wake(ticket3)).rejects.toMatchObject({
      name: "SessionExpiredError",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("enforces offline, platform, and abort fences at web retry and publication boundaries", async () => {
    const sessionRef = { current: null as Session | null };
    let online = true;
    let desktopHost = false;
    const retryGate = makeDeferred<Response>();
    const fetchGate = makeDeferred<Response>();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockReturnValueOnce(retryGate.promise)
      .mockReturnValueOnce(fetchGate.promise);
    const rebind = () => {
      configureWebTransport(fetchImpl, undefined, {
        isOnline: () => {
          return online;
        },
        isDesktopHost: () => {
          return desktopHost;
        },
      });
    };
    const ticket1 = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    rebind();
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      online = false;
      sessionRef.current = makeFakeSession(USER_A_ID, "test-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });
    await expect(JobTransport.wake(ticket1)).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "unavailable",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");

    // Going offline while the 401 retry fetch is in flight preserves unavailable.
    online = true;
    JobSession.__resetForTests();
    const ticketRetry = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    rebind();
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "test-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });
    const pendingRetry = JobTransport.wake(ticketRetry);
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalledTimes(3);
    });
    online = false;
    retryGate.resolve(new Response(null, { status: 204 }));
    await expect(pendingRetry).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "unavailable",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");

    online = true;
    JobSession.__resetForTests();
    const ticket2 = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    rebind();
    const pendingPub = JobTransport.wake(ticket2);
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalledTimes(4);
    });
    desktopHost = true;
    fetchGate.resolve(new Response(null, { status: 204 }));
    await expect(pendingPub).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "stale",
    });
  });

  it("enforces desktop publication offline/401 suspension and case-insensitive byId UUID matching", async () => {
    let online = true;
    const ipcGate = makeDeferred<JobReply>();
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      isOnline: () => {
        return online;
      },
      callIpcExecute: () => {
        return ipcGate.promise;
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();

    const pendingOffline = JobTransport.wake(readReadyTicket());
    await Promise.resolve();
    online = false;
    ipcGate.resolve({ kind: "accepted", status: 204, data: null });
    await expect(pendingOffline).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "unavailable",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");

    online = true;
    JobSession.__resetForTests();
    const row = makeFakeJobRow(JOB_1_ID.toLowerCase());
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute: async (req) => {
        return req.op.kind === "byId"
          ? { kind: "rows", rows: [row] }
          : { kind: "failure", reason: "http", status: 401, data: null };
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket = readReadyTicket();

    expect(
      await JobTransport.execute(
        { kind: "byId", jobId: JOB_1_ID.toUpperCase() },
        ticket,
      ),
    ).toEqual({ kind: "rows", rows: [row] });
    await expect(JobTransport.wake(ticket)).rejects.toMatchObject({
      name: "SessionExpiredError",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });
});
