/*
 * Regression tests for joined unrotated 401 coalescing, post-probe currency
 * fencing, flight-keyed staggered completion, throwing expiry callback
 * isolation, and pre-platform offline suspension.
 */

import { AuthApiError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import {
  configureDesktopTransport,
  configureWebTransport,
  initWebSession,
  makeDeferred,
  makeFakeSession,
  readReadyTicket,
  USER_A_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import { ServerApiJobRefreshHelpers } from "$/ServerApiClient/ServerApiJobRefreshHelpers.ts";
import { ServerApiSessionRefresher } from "$/ServerApiClient/ServerApiSessionRefresher.ts";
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

describe("JobTransport refresh edge-case regressions", () => {
  type SessionReply = { data: { session: Session | null }; error: null };
  const makeSessionDeferred = () => {
    return makeDeferred<SessionReply>();
  };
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

  it("skips re-refresh when same 401 joins unrotated flight", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWeb({ sessionRef });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-1");
    const refreshGate = makeDeferred();
    fakeAuth.refreshSession.mockImplementation(async () => {
      await refreshGate.promise;
      return {
        data: { session: makeFakeSession(USER_A_ID, "tok-1") },
        error: null,
      };
    });

    const caller1 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-1",
    });
    await vi.waitFor(() => {
      expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    });
    const caller2 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-1",
    });
    refreshGate.resolve();
    const [session1, session2] = await Promise.all([caller1, caller2]);
    expect(session1).toBeUndefined();
    expect(session2).toBeUndefined();
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("skips refreshSession if ticket turns stale after pre-probe", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWeb({ sessionRef });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-1");
    let currentChecks = 0;

    const result = await ServerApiSessionRefresher.refreshForJobs(ticket, {
      isCurrent: () => {
        currentChecks += 1;
        return currentChecks <= 4;
      },
    });
    expect(result).toBeUndefined();
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
  });

  it("coalesces staggered probes by flightKey on cloned scopes", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket1 = await initWeb({ sessionRef });
    const ticket2 = Object.freeze({
      scope: Object.freeze({ ...ticket1.scope }),
      revision: ticket1.revision,
    });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-old");
    const caller2Probe = makeSessionDeferred();
    let probeCalls = 0;
    fakeAuth.getSession.mockImplementation(async () => {
      probeCalls += 1;
      if (probeCalls === 2) {
        return await caller2Probe.promise;
      }
      return { data: { session: sessionRef.current }, error: null };
    });
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "tok-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });

    const caller1 = ServerApiSessionRefresher.refreshForJobs(ticket1, {
      rejectedAccessToken: "tok-old",
    });
    const caller2 = ServerApiSessionRefresher.refreshForJobs(ticket2, {
      rejectedAccessToken: "tok-old",
    });
    expect((await caller1)?.access_token).toBe("tok-fresh");
    caller2Probe.resolve({
      data: { session: makeFakeSession(USER_A_ID, "tok-old") },
      error: null,
    });
    expect((await caller2)?.access_token).toBe("tok-fresh");
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);

    // Staggered probe after same-token unrotated flight must not re-refresh.
    fakeAuth.refreshSession.mockClear();
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-stuck");
    const stuckProbe = makeSessionDeferred();
    let stuckCalls = 0;
    fakeAuth.getSession.mockImplementation(async () => {
      stuckCalls += 1;
      if (stuckCalls === 2) {
        return await stuckProbe.promise;
      }
      return { data: { session: sessionRef.current }, error: null };
    });
    fakeAuth.refreshSession.mockResolvedValue({
      data: { session: makeFakeSession(USER_A_ID, "tok-stuck") },
      error: null,
    });
    const stuck1 = ServerApiSessionRefresher.refreshForJobs(ticket1, {
      rejectedAccessToken: "tok-stuck",
    });
    const stuck2 = ServerApiSessionRefresher.refreshForJobs(ticket2, {
      rejectedAccessToken: "tok-stuck",
    });
    expect(await stuck1).toBeUndefined();
    stuckProbe.resolve({
      data: { session: makeFakeSession(USER_A_ID, "tok-stuck") },
      error: null,
    });
    expect(await stuck2).toBeUndefined();
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    expect(
      ServerApiJobRefreshHelpers.__getRetainedFlightCountsForTests(),
    ).toEqual({ completed: 0, activeProbes: 0 });
  });

  it("joins active flight when probe and refresh settle together", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWeb({ sessionRef });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-old");
    const caller2Probe = makeSessionDeferred();
    const refreshGate = makeSessionDeferred();
    let probeCalls = 0;
    fakeAuth.getSession.mockImplementation(async () => {
      probeCalls += 1;
      if (probeCalls === 2) {
        return await caller2Probe.promise;
      }
      return { data: { session: sessionRef.current }, error: null };
    });
    fakeAuth.refreshSession.mockImplementation(async () => {
      return await refreshGate.promise;
    });

    const caller1 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-old",
    });
    const caller2 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-old",
    });
    await vi.waitFor(() => {
      expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    });

    const fresh = makeFakeSession(USER_A_ID, "tok-fresh");
    sessionRef.current = fresh;
    caller2Probe.resolve({
      data: { session: makeFakeSession(USER_A_ID, "tok-old") },
      error: null,
    });
    refreshGate.resolve({ data: { session: fresh }, error: null });

    const [session1, session2] = await Promise.all([caller1, caller2]);
    expect(session1?.access_token).toBe("tok-fresh");
    expect(session2?.access_token).toBe("tok-fresh");
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    expect(
      ServerApiJobRefreshHelpers.__getRetainedFlightCountsForTests(),
    ).toEqual({ completed: 0, activeProbes: 0 });
  });

  it("isolates throwing expiry callback on pre-probe error", async () => {
    const sessionRef = { current: null as Session | null };
    const onExpired = vi.fn(() => {
      throw new Error("expiry-callback-failed");
    });
    ServerApiSessionRefresher.setOnExpired(onExpired);
    const ticket = await initWeb({ sessionRef });
    fakeAuth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
    });

    await expect(
      ServerApiSessionRefresher.refreshForJobs(ticket, {
        rejectedAccessToken: "test-old",
      }),
    ).resolves.toBeUndefined();
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
  });

  it("suspends ready ticket when offline before waitForPlatform", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi.fn<typeof fetch>();
    const ticket = await initWeb({ sessionRef, fetchImpl });
    const waitForPlatform = vi.fn(async () => {
      return "web" as const;
    });
    configureWebTransport(fetchImpl, waitForPlatform, {
      isOnline: () => {
        return false;
      },
      isDesktopHost: () => {
        return false;
      },
    });

    await expect(JobTransport.wake(ticket)).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "unavailable",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(waitForPlatform).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns undefined if ticket turns stale during reuse probe", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWeb({ sessionRef });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-fresh");
    let currentChecks = 0;

    const reused = await ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-old",
      isCurrent: () => {
        currentChecks += 1;
        return currentChecks <= 3;
      },
    });
    expect(reused).toBeUndefined();
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
  });

  it("evicts completed flight records after active probes finish", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWeb({ sessionRef });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-old");
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "tok-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });

    const refreshed = await ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-old",
    });
    expect(refreshed?.access_token).toBe("tok-fresh");
    expect(
      ServerApiJobRefreshHelpers.__getRetainedFlightCountsForTests(),
    ).toEqual({ completed: 0, activeProbes: 0 });
  });

  it("fences desktop ticket as stale when desktop host is absent", async () => {
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute: async () => {
        return { kind: "accepted", status: 204, data: null };
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket = readReadyTicket();

    JobTransport.__configureForTests({
      isOnline: () => {
        return false;
      },
      isDesktopHost: () => {
        return false;
      },
    });
    await expect(JobTransport.wake(ticket)).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "stale",
    });
    expect(JobSession.getSnapshot().state).toBe("ready");
  });
});
