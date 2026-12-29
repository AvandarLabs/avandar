/**
 * AbortSignal fencing and shared-waiter refresh tests for `JobTransport` and
 * `ServerApiSessionRefresher` on 401 pre-probes and overlapping flights.
 */
import { AuthApiError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import {
  initWebSession,
  JOB_1_ID,
  makeDeferred,
  makeFakeSession,
  USER_A_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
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

type AuthSessionReply = {
  data: { session: Session | null };
  error: AuthApiError | null;
};

const NETWORK_ABORT_REPLY = {
  kind: "failure",
  reason: "network",
  status: 0,
  data: null,
};
const ACCEPTED_REPLY = { kind: "accepted", status: 204, data: null };

function _makeFreshTokenFetch(): typeof fetch {
  return vi.fn<typeof fetch>(async (_input, init) => {
    const authHeader = new Headers(init?.headers).get("Authorization");
    return authHeader === "Bearer tok-fresh"
      ? new Response(null, { status: 204 })
      : new Response(null, { status: 401 });
  });
}

function _wireConcurrentPreProbeMocks(options: {
  sessionRef: { current: Session | null };
  onSecondRefresh?: () => Promise<AuthSessionReply>;
}) {
  const { sessionRef, onSecondRefresh } = options;
  const caller1PreProbe = makeDeferred<AuthSessionReply>();
  const caller2PreProbe = makeDeferred<AuthSessionReply>();
  const firstRefreshGate = makeDeferred<AuthSessionReply>();
  const counter = { getSessionCalls: 0 };
  fakeAuth.getSession.mockImplementation(() => {
    counter.getSessionCalls += 1;
    if (counter.getSessionCalls === 3) {
      return caller1PreProbe.promise;
    }
    if (counter.getSessionCalls === 4) {
      return caller2PreProbe.promise;
    }
    return Promise.resolve({
      data: { session: sessionRef.current },
      error: null,
    });
  });
  fakeAuth.refreshSession.mockImplementationOnce(() => {
    return firstRefreshGate.promise;
  });
  if (onSecondRefresh !== undefined) {
    fakeAuth.refreshSession.mockImplementationOnce(onSecondRefresh);
  }
  return { caller1PreProbe, caller2PreProbe, firstRefreshGate, counter };
}

async function _setupConcurrentPreProbes(options: {
  sessionRef: { current: Session | null };
  onSecondRefresh?: () => Promise<AuthSessionReply>;
}) {
  const ticket = await initWebSession({
    sessionRef: options.sessionRef,
    getSessionMock: fakeAuth.getSession,
    fetchImpl: _makeFreshTokenFetch(),
  });
  const mocks = _wireConcurrentPreProbeMocks(options);
  const controller1 = new AbortController();
  const call1 = JobTransport.execute(
    { kind: "wake" },
    ticket,
    controller1.signal,
  );
  const call2 = JobTransport.execute(
    { kind: "wake" },
    ticket,
    new AbortController().signal,
  );
  await vi.waitFor(() => {
    expect(mocks.counter.getSessionCalls).toBe(4);
  });
  mocks.caller1PreProbe.resolve({
    data: { session: options.sessionRef.current },
    error: null,
  });
  await vi.waitFor(() => {
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
  });
  return {
    call1,
    call2,
    controller1,
    caller2PreProbe: mocks.caller2PreProbe,
    firstRefreshGate: mocks.firstRefreshGate,
  };
}

describe("JobTransport 401 refresh abort fencing", () => {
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

  it("skips refreshSession and onExpired when sole caller aborts during 401 getSession pre-probe", async () => {
    const sessionRef = { current: null as Session | null };
    const onExpired = vi.fn();
    ServerApiSessionRefresher.setOnExpired(onExpired);
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });

    const preProbeGate = makeDeferred<AuthSessionReply>();
    let getSessionCalls = 0;
    fakeAuth.getSession.mockImplementation(() => {
      getSessionCalls += 1;
      if (getSessionCalls === 2) {
        return preProbeGate.promise;
      }
      return Promise.resolve({
        data: { session: sessionRef.current },
        error: null,
      });
    });

    const controller = new AbortController();
    const pending = JobTransport.execute(
      { kind: "cancel", jobId: JOB_1_ID },
      ticket,
      controller.signal,
    );
    await vi.waitFor(() => {
      expect(getSessionCalls).toBe(2);
    });

    controller.abort();
    preProbeGate.resolve({
      data: { session: null },
      error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
    });

    await expect(pending).resolves.toEqual(NETWORK_ABORT_REPLY);
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
    expect(onExpired).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("keeps a shared 401 refresh flight alive for Caller 2 when Caller 1 aborts", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = _makeFreshTokenFetch();
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    const refreshGate = makeDeferred<AuthSessionReply>();
    fakeAuth.refreshSession.mockImplementationOnce(() => {
      return refreshGate.promise;
    });

    const controller1 = new AbortController();
    const call1 = JobTransport.execute(
      { kind: "wake" },
      ticket,
      controller1.signal,
    );
    await vi.waitFor(() => {
      expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    });

    const call2 = JobTransport.execute(
      { kind: "wake" },
      ticket,
      new AbortController().signal,
    );
    await vi.waitFor(() => {
      expect(fetchImpl).toHaveBeenCalledTimes(2);
    });
    await Promise.resolve();
    await Promise.resolve();

    controller1.abort();
    const fresh = makeFakeSession(USER_A_ID, "tok-fresh");
    sessionRef.current = fresh;
    refreshGate.resolve({ data: { session: fresh }, error: null });

    const [reply1, reply2] = await Promise.all([call1, call2]);
    expect(reply1).toEqual(NETWORK_ABORT_REPLY);
    expect(reply2).toEqual(ACCEPTED_REPLY);
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("does not poison a concurrent pre-probing caller when an aborted solo refresh rotated the session", async () => {
    const sessionRef = { current: null as Session | null };
    const suspendSpy = vi.spyOn(JobSession, "suspend");
    const setup = await _setupConcurrentPreProbes({ sessionRef });

    setup.controller1.abort();
    const fresh = makeFakeSession(USER_A_ID, "tok-fresh");
    sessionRef.current = fresh;
    setup.firstRefreshGate.resolve({ data: { session: fresh }, error: null });
    await expect(setup.call1).resolves.toEqual(NETWORK_ABORT_REPLY);

    setup.caller2PreProbe.resolve({
      data: { session: makeFakeSession(USER_A_ID, "test-old") },
      error: null,
    });
    await expect(setup.call2).resolves.toEqual(ACCEPTED_REPLY);
    expect(suspendSpy).not.toHaveBeenCalled();
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("lets a concurrent pre-probing caller run its own refresh when an aborted solo refresh did not rotate", async () => {
    const sessionRef = { current: null as Session | null };
    const suspendSpy = vi.spyOn(JobSession, "suspend");
    const fresh = makeFakeSession(USER_A_ID, "tok-fresh");
    const setup = await _setupConcurrentPreProbes({
      sessionRef,
      onSecondRefresh: () => {
        sessionRef.current = fresh;
        return Promise.resolve({ data: { session: fresh }, error: null });
      },
    });

    setup.controller1.abort();
    setup.firstRefreshGate.resolve({ data: { session: null }, error: null });
    await expect(setup.call1).resolves.toEqual(NETWORK_ABORT_REPLY);

    setup.caller2PreProbe.resolve({
      data: { session: makeFakeSession(USER_A_ID, "test-old") },
      error: null,
    });
    await expect(setup.call2).resolves.toEqual(ACCEPTED_REPLY);
    expect(suspendSpy).not.toHaveBeenCalled();
    expect(JobSession.getSnapshot().state).toBe("ready");
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(2);
  });

  it("retries cleanly when a live caller joins during an aborted flight settlement window", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl: vi.fn<typeof fetch>(),
    });
    const firstGate = makeDeferred<AuthSessionReply>();
    const fresh = makeFakeSession(USER_A_ID, "tok-fresh");
    fakeAuth.refreshSession
      .mockImplementationOnce(() => {
        return firstGate.promise;
      })
      .mockImplementationOnce(() => {
        sessionRef.current = fresh;
        return Promise.resolve({ data: { session: fresh }, error: null });
      });

    let caller1Live = true;
    const call1 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "test-old",
      isCurrent: () => {
        return caller1Live;
      },
    });
    await vi.waitFor(() => {
      expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    });

    caller1Live = false;
    firstGate.resolve({ data: { session: fresh }, error: null });
    // Flush executeRefreshSession -> executeActualRefresh so runFlight has
    // returned undefined while inFlightJobRefreshes still holds the entry.
    await Promise.resolve();
    await Promise.resolve();

    const call2 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "test-old",
      isCurrent: () => {
        return true;
      },
    });

    const [res1, res2] = await Promise.all([call1, call2]);
    expect(res1).toBeUndefined();
    expect(res2?.access_token).toBe("tok-fresh");
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(2);
  });
});
