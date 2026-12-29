/*
 * Unit tests for web 401 recovery in `JobTransport` and
 * `ServerApiSessionRefresher.refreshForJobs`: concurrent single-flight
 * coalescing, delayed rotation reuse, reads/cancel retry, and JobSession
 * recovery.
 */

import {
  AuthApiError,
  AuthRetryableFetchError,
  type Session,
} from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import {
  initWebSession,
  JOB_1_ID,
  makeDeferred,
  makeFakeJobRow,
  makeFakeSession,
  readReadyTicket,
  USER_A_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import {
  JobTransport,
  JobUnavailableError,
} from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import {
  ServerApiSessionRefresher,
  SessionExpiredError,
} from "$/ServerApiClient/ServerApiSessionRefresher.ts";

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

describe("JobTransport web 401 recovery and coalescing", () => {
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

  it("coalesces concurrent 401 refreshes and reuses rotated bearer for a delayed initial 401", async () => {
    const sessionRef = { current: null as Session | null };
    const delayed401Gate = makeDeferred();
    let oldCount = 0;
    const seenAuth: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (_url, init) => {
      const auth = new Headers(init?.headers).get("Authorization") ?? "";
      seenAuth.push(auth);
      if (auth === "Bearer test-old") {
        oldCount += 1;
        if (oldCount === 3) {
          await delayed401Gate.promise;
        }
        return new Response(null, { status: 401 });
      }
      return new Response(null, { status: 204 });
    });
    const refreshGate = makeDeferred();
    fakeAuth.refreshSession.mockImplementation(async () => {
      await refreshGate.promise;
      sessionRef.current = makeFakeSession(USER_A_ID, "test-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });

    const pending = [
      JobTransport.wake(ticket),
      JobTransport.wake(ticket),
      JobTransport.wake(ticket),
    ];
    await Promise.resolve();
    refreshGate.resolve();
    await expect(Promise.all([pending[0], pending[1]])).resolves.toEqual([
      null,
      null,
    ]);
    delayed401Gate.resolve();
    await expect(pending[2]).resolves.toBeNull();
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    expect(
      seenAuth.filter((entry) => {
        return entry === "Bearer test-fresh";
      }),
    ).toHaveLength(3);
  });

  it("retries 401 once for byId, unfinished, and cancel, and never retries parse or cancel refusal", async () => {
    const sessionRef = { current: null as Session | null };
    const row = makeFakeJobRow(JOB_1_ID);
    const fetchImpl = vi.fn<typeof fetch>(async (rawUrl, init) => {
      if (
        new Headers(init?.headers).get("Authorization") === "Bearer test-old"
      ) {
        return new Response(null, { status: 401 });
      }
      const url = String(rawUrl);
      if (url.includes("rpc_background_jobs__cancel")) {
        return new Response(null, { status: 204 });
      }
      return Response.json(url.includes("or=") ? [] : [row]);
    });
    fakeAuth.refreshSession.mockImplementation(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "test-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });
    const ticket = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });

    expect(
      await JobTransport.execute({ kind: "byId", jobId: JOB_1_ID }, ticket),
    ).toEqual({ kind: "rows", rows: [row] });
    sessionRef.current = makeFakeSession(USER_A_ID, "test-old");
    expect(await JobTransport.execute({ kind: "unfinished" }, ticket)).toEqual({
      kind: "rows",
      rows: [row],
    });
    sessionRef.current = makeFakeSession(USER_A_ID, "test-old");
    expect(
      await JobTransport.execute({ kind: "cancel", jobId: JOB_1_ID }, ticket),
    ).toEqual({ kind: "rpcAccepted", data: null });

    fetchImpl.mockReset();
    fetchImpl
      .mockResolvedValueOnce(new Response("not-json", { status: 200 }))
      .mockResolvedValueOnce(
        Response.json({ hint: "cancel_not_allowed" }, { status: 403 }),
      );
    expect(
      await JobTransport.execute({ kind: "byId", jobId: JOB_1_ID }, ticket),
    ).toEqual({ kind: "failure", reason: "invalid", status: 200, data: null });
    expect(
      await JobTransport.execute({ kind: "cancel", jobId: JOB_1_ID }, ticket),
    ).toEqual({
      kind: "failure",
      reason: "cancel_not_allowed",
      status: 403,
      data: null,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("fires expiry once on definitive rejection, never on temporary error, and recovers via JobSession recheck", async () => {
    const sessionRef = { current: null as Session | null };
    const onExpired = vi.fn();
    ServerApiSessionRefresher.setOnExpired(onExpired);
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    fakeAuth.refreshSession
      .mockResolvedValueOnce({
        data: { session: null },
        error: new AuthRetryableFetchError("offline", 0),
      })
      .mockImplementationOnce(async () => {
        sessionRef.current = makeFakeSession(USER_A_ID, "test-recovered");
        return { data: { session: sessionRef.current }, error: null };
      })
      .mockResolvedValueOnce({
        data: { session: null },
        error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
      });
    const ticket1 = await initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });

    await expect(JobTransport.wake(ticket1)).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(onExpired).not.toHaveBeenCalled();
    expect(JobSession.getSnapshot().state).toBe("suspended");
    await expect(
      JobTransport.wake({
        scope: ticket1.scope,
        revision: JobSession.getSnapshot().revision,
      }),
    ).rejects.toBeInstanceOf(JobUnavailableError);

    const refreshSpy = vi.spyOn(ServerApiSessionRefresher, "refreshForJobs");
    await JobSession.recheck();
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("ready");
    await expect(JobTransport.wake(readReadyTicket())).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(onExpired).toHaveBeenCalledTimes(1);
  });
});
