/*
 * Regression tests for refresh expiry handling, concurrent distinct rejected
 * bearers, malformed auth replies, offline/platform/abort fences at send,
 * retry, and publication boundaries, and case-insensitive byId matching.
 */

import { AuthApiError } from "@supabase/supabase-js";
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
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import { JobUnavailableError } from "$/ServerApiClient/JobUnavailableError.ts";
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

describe("JobTransport and refresher hardening regressions", () => {
  const initWeb = (options: {
    sessionRef: { current: Session | null };
    fetchImpl?: typeof fetch;
  }) => {
    return initWebSession({
      sessionRef: options.sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl: options.fetchImpl ?? vi.fn<typeof fetch>(),
    });
  };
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

  it("dedupes expiry per scope and fires again after new sign-in", async () => {
    const sessionRef = { current: null as Session | null };
    const onExpired = vi.fn();
    ServerApiSessionRefresher.setOnExpired(onExpired);
    const ticket1 = await initWeb({ sessionRef });

    fakeAuth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
    });
    expect(
      await ServerApiSessionRefresher.refreshForJobs(ticket1, {
        rejectedAccessToken: "test-old",
      }),
    ).toBeUndefined();
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();

    JobSession.suspend(ticket1);
    sessionRef.current = null;
    fakeAuth.refreshSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });
    await JobSession.recheck();
    expect(JobSession.getSnapshot().state).toBe("signedOut");
    expect(onExpired).toHaveBeenCalledTimes(1);

    sessionRef.current = makeFakeSession(USER_A_ID, "tok-gen2");
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket2 = readReadyTicket();
    expect(ticket2.scope.generation).toBeGreaterThan(ticket1.scope.generation);
    fakeAuth.refreshSession.mockResolvedValueOnce({
      data: { session: null },
      error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
    });
    await ServerApiSessionRefresher.refreshForJobs(ticket2, {
      rejectedAccessToken: "tok-gen2",
    });
    expect(onExpired).toHaveBeenCalledTimes(2);
  });

  it("never returns a caller's own rejected bearer under overlap", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWeb({ sessionRef });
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

    // Same-tick caller with rejectedAccessToken joins sync-registered flight.
    fakeAuth.getSession.mockClear();
    fakeAuth.refreshSession.mockClear();
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-3");
    const syncGate = makeDeferred();
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      await syncGate.promise;
      sessionRef.current = makeFakeSession(USER_A_ID, "tok-4");
      return { data: { session: sessionRef.current }, error: null };
    });
    const first = ServerApiSessionRefresher.refreshForJobs(ticket);
    const second = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-1",
    });
    syncGate.resolve();
    const [sync1, sync2] = await Promise.all([first, second]);
    expect(sync1?.access_token).toBe("tok-4");
    expect(sync2?.access_token).toBe("tok-4");
    expect(fakeAuth.getSession).toHaveBeenCalledTimes(1);
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("suspends the session on malformed auth replies", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const expectSuspended = () => {
      expect(JobSession.getSnapshot().state).toBe("suspended");
    };
    const ticket1 = await initWeb({ sessionRef, fetchImpl });
    fakeAuth.getSession.mockResolvedValueOnce(null);
    await expect(JobTransport.wake(ticket1)).rejects.toBeInstanceOf(
      JobUnavailableError,
    );
    expectSuspended();

    JobSession.__resetForTests();
    const ticket2 = await initWeb({ sessionRef, fetchImpl });
    fakeAuth.refreshSession.mockResolvedValueOnce({
      data: { session: { user: { id: USER_A_ID }, access_token: 42 } },
      error: null,
    });
    await expect(JobTransport.wake(ticket2)).rejects.toMatchObject({
      name: "SessionExpiredError",
    });
    expectSuspended();

    JobSession.__resetForTests();
    const ticket3 = await initWeb({ sessionRef, fetchImpl });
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
    expectSuspended();

    JobSession.__resetForTests();
    const ticket4 = await initWeb({ sessionRef, fetchImpl });
    fakeAuth.getSession.mockResolvedValueOnce({
      data: { session: makeFakeSession("   ", "tok-blank-uid") },
      error: null,
    });
    await expect(JobTransport.wake(ticket4)).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "unavailable",
    });
    expectSuspended();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("enforces offline and platform fences on retry/publication", async () => {
    const unavailable = { name: "JobUnavailableError", reason: "unavailable" };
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
    const ticket1 = await initWeb({ sessionRef, fetchImpl });
    rebind();
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      online = false;
      sessionRef.current = makeFakeSession(USER_A_ID, "test-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });
    await expect(JobTransport.wake(ticket1)).rejects.toMatchObject(unavailable);
    expect(JobSession.getSnapshot().state).toBe("suspended");

    // Going offline during the 401 retry fetch preserves unavailable.
    online = true;
    JobSession.__resetForTests();
    const ticketRetry = await initWeb({ sessionRef, fetchImpl });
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
    await expect(pendingRetry).rejects.toMatchObject(unavailable);
    expect(JobSession.getSnapshot().state).toBe("suspended");

    online = true;
    JobSession.__resetForTests();
    const ticket2 = await initWeb({ sessionRef, fetchImpl });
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

  it("suspends the session when the desktop goes offline during a wake", async () => {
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
  });

  it("matches desktop byId rows regardless of UUID case", async () => {
    const row = makeFakeJobRow(JOB_1_ID.toLowerCase());
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute: async () => {
        return { kind: "rows", rows: [row] };
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const byId = await JobTransport.execute(
      { kind: "byId", jobId: JOB_1_ID.toUpperCase() },
      readReadyTicket(),
    );
    expect(byId).toEqual({ kind: "rows", rows: [row] });
  });

  it("suspends the session on a desktop 401 wake reply", async () => {
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute: async () => {
        return { kind: "failure", reason: "http", status: 401, data: null };
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    await expect(JobTransport.wake(readReadyTicket())).rejects.toMatchObject({
      name: "SessionExpiredError",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });
});
