/*
 * Regression tests for unrotated 401 bearer guards, staggered concurrent
 * getSession probe coalescing, same-user cross-tab expiry suppression,
 * pre/post-platform fences, and unfinished row reply validation.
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
  USER_B_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import {
  ServerApiSessionRefresher,
  SessionExpiredError,
} from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob.ts";
import type { Session } from "@supabase/supabase-js";

const JOB_2_ID = "44444444-4444-4444-8444-444444444444";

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

describe("JobTransport refresh coalescing and reply hardening", () => {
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

  it("suspends without retry when refresh returns rejected token", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const ticket = await initWeb({ sessionRef, fetchImpl });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-1");
    fakeAuth.refreshSession.mockResolvedValue({
      data: { session: makeFakeSession(USER_A_ID, "tok-1") },
      error: null,
    });

    await expect(JobTransport.wake(ticket)).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });

  it("suspends without retry when live check sees rejected token", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const ticket = await initWeb({ sessionRef, fetchImpl });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-1");
    JobTransport.__configureForTests({
      isOnline: () => {
        return true;
      },
      waitForPlatform: async () => {
        return "web";
      },
      isDesktopHost: () => {
        return false;
      },
      getSupabaseUrl: () => {
        return "https://api.example.test";
      },
      getSupabaseAnonKey: () => {
        return "test-anon-key";
      },
      fetchImpl,
      refreshForJobs: async () => {
        return makeFakeSession(USER_A_ID, "tok-1");
      },
    });

    await expect(JobTransport.wake(ticket)).rejects.toBeInstanceOf(
      SessionExpiredError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });

  it("coalesces staggered 401 probes after first refresh ends", async () => {
    const sessionRef = { current: null as Session | null };
    const ticket = await initWeb({ sessionRef });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-old");
    const caller2Probe = makeDeferred<{
      data: { session: Session | null };
      error: null;
    }>();
    let getSessionCalls = 0;
    fakeAuth.getSession.mockImplementation(async () => {
      getSessionCalls += 1;
      if (getSessionCalls === 2) {
        return await caller2Probe.promise;
      }
      return { data: { session: sessionRef.current }, error: null };
    });
    fakeAuth.refreshSession.mockImplementation(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "tok-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });

    const caller1 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-old",
    });
    const caller2 = ServerApiSessionRefresher.refreshForJobs(ticket, {
      rejectedAccessToken: "tok-old",
    });
    expect((await caller1)?.access_token).toBe("tok-fresh");

    caller2Probe.resolve({
      data: { session: makeFakeSession(USER_A_ID, "tok-old") },
      error: null,
    });
    expect((await caller2)?.access_token).toBe("tok-fresh");
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
  });

  it("skips expiry when another user or fresh token is live", async () => {
    const sessionRef = { current: null as Session | null };
    const onExpired = vi.fn();
    ServerApiSessionRefresher.setOnExpired(onExpired);
    const ticket = await initWeb({ sessionRef });
    sessionRef.current = makeFakeSession(USER_A_ID, "tok-old");

    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_B_ID, "b-tok");
      return {
        data: { session: null },
        error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
      };
    });
    expect(
      await ServerApiSessionRefresher.refreshForJobs(ticket, {
        rejectedAccessToken: "tok-old",
      }),
    ).toBeUndefined();
    expect(onExpired).not.toHaveBeenCalled();

    sessionRef.current = makeFakeSession(USER_A_ID, "tok-old");
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "tok-fresh");
      return {
        data: { session: null },
        error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
      };
    });
    expect(
      await ServerApiSessionRefresher.refreshForJobs(ticket, {
        rejectedAccessToken: "tok-old",
      }),
    ).toBeUndefined();
    expect(onExpired).not.toHaveBeenCalled();

    sessionRef.current = makeFakeSession(USER_A_ID, "tok-old");
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      const expired = makeFakeSession(USER_A_ID, "tok-expired");
      expired.expires_at = Math.floor(Date.now() / 1000) - 60;
      sessionRef.current = expired;
      return {
        data: { session: null },
        error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
      };
    });
    expect(
      await ServerApiSessionRefresher.refreshForJobs(ticket, {
        rejectedAccessToken: "tok-old",
      }),
    ).toBeUndefined();
    expect(onExpired).toHaveBeenCalledTimes(1);
  });

  it("fences desktop-hosted web ticket and post-platform offline", async () => {
    const sessionRef = { current: null as Session | null };
    const fetchImpl = vi.fn<typeof fetch>();
    const ticket = await initWeb({ sessionRef, fetchImpl });

    configureWebTransport(fetchImpl, undefined, {
      isOnline: () => {
        return false;
      },
      isDesktopHost: () => {
        return true;
      },
    });
    await expect(JobTransport.wake(ticket)).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "stale",
    });
    expect(JobSession.getSnapshot().state).toBe("ready");

    let online = true;
    const platformGate = makeDeferred<"web">();
    configureWebTransport(
      fetchImpl,
      () => {
        return platformGate.promise;
      },
      {
        isOnline: () => {
          return online;
        },
        isDesktopHost: () => {
          return false;
        },
      },
    );
    const pending = JobTransport.wake(ticket);
    online = false;
    platformGate.resolve("web");
    await expect(pending).rejects.toMatchObject({
      name: "JobUnavailableError",
      reason: "unavailable",
    });
    expect(JobSession.getSnapshot().state).toBe("suspended");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects unfinished rows with wrong owner, status, or dupes", async () => {
    const queuedRow = {
      ...makeFakeJobRow(JOB_1_ID),
      status: "queued" as const,
    };
    const runningRow = {
      ...makeFakeJobRow(JOB_2_ID),
      status: "running" as const,
    };
    const responses = [
      {
        kind: "rows" as const,
        rows: [{ ...queuedRow, created_by: USER_B_ID }],
      },
      {
        kind: "rows" as const,
        rows: [
          createPartialDoubleForTest<BackgroundJob.T<"DBRead">>({
            ...queuedRow,
            status: "completed",
          }),
        ],
      },
      {
        kind: "rows" as const,
        rows: [
          makeFakeJobRow(JOB_1_ID.toLowerCase()),
          makeFakeJobRow(JOB_1_ID.toUpperCase()),
        ],
      },
      { kind: "rows" as const, rows: [queuedRow, runningRow] },
    ];
    let index = 0;
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute: async () => {
        const reply = responses[index]!;
        index += 1;
        return reply;
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket = readReadyTicket();

    const invalid = {
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    };
    expect(await JobTransport.execute({ kind: "unfinished" }, ticket)).toEqual(
      invalid,
    );
    expect(await JobTransport.execute({ kind: "unfinished" }, ticket)).toEqual(
      invalid,
    );
    expect(await JobTransport.execute({ kind: "unfinished" }, ticket)).toEqual(
      invalid,
    );
    expect(await JobTransport.execute({ kind: "unfinished" }, ticket)).toEqual({
      kind: "rows",
      rows: [queuedRow, runningRow],
    });
  });
});
