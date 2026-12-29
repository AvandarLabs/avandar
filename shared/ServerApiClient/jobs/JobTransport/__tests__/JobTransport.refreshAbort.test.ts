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

    const preProbeGate = makeDeferred<{
      data: { session: Session | null };
      error: AuthApiError | null;
    }>();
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

    await expect(pending).resolves.toEqual({
      kind: "failure",
      reason: "network",
      status: 0,
      data: null,
    });
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
    expect(onExpired).not.toHaveBeenCalled();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("keeps a shared 401 refresh flight alive for Caller 2 when Caller 1 aborts", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      const authHeader = new Headers(init?.headers).get("Authorization");
      if (authHeader === "Bearer tok-fresh") {
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 401 });
    });
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
    const refreshGate = makeDeferred<{
      data: { session: Session | null };
      error: null;
    }>();
    fakeAuth.refreshSession.mockImplementationOnce(() => {
      return refreshGate.promise;
    });

    const controller1 = new AbortController();
    const controller2 = new AbortController();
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
      controller2.signal,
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
    expect(reply1).toEqual({
      kind: "failure",
      reason: "network",
      status: 0,
      data: null,
    });
    expect(reply2).toEqual({ kind: "accepted", status: 204, data: null });
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
