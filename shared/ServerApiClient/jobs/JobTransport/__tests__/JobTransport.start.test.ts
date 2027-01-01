/*
 * Unit tests proving `JobTransport` sends a paid start request at most once:
 * 401 recovery without a resend, owner fencing before the send, lost
 * replies, and desktop routing with no renderer fallback.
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
  makeFakeSession,
  readReadyTicket,
  USER_A_ID,
  USER_B_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobTransport } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import { createStartGeocodeDatasetOpForTest } from "$/test-utils/createStartGeocodeDatasetOpForTest.ts";
import type {
  BackgroundJobExecuteRequest,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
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

const STALE_REPLY: JobReply = {
  kind: "failure",
  reason: "stale",
  status: 0,
  data: null,
};
const SESSION_REJECTED_REPLY: JobReply = {
  kind: "failure",
  reason: "session",
  status: 401,
  data: null,
};
const SESSION_REFRESHED_REPLY: JobReply = {
  kind: "failure",
  reason: "session_refreshed",
  status: 401,
  data: null,
};

describe("JobTransport start", () => {
  const sessionRef = { current: null as Session | null };
  const initWeb = (fetchImpl: typeof fetch) => {
    return initWebSession({
      sessionRef,
      getSessionMock: fakeAuth.getSession,
      fetchImpl,
    });
  };
  const switchOwner = async () => {
    sessionRef.current = makeFakeSession(USER_B_ID, "b-tok");
    JobSession.observe("SIGNED_IN", USER_B_ID);
    await JobSession.recheck();
  };

  beforeEach(() => {
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    sessionRef.current = null;
    vi.resetAllMocks();
  });

  afterEach(() => {
    JobSession.__resetForTests();
    JobTransport.__resetForTests();
    vi.restoreAllMocks();
  });

  it("refreshes the session after a 401 and waits for a new request to send again", async () => {
    const seenAuth: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (_url, init) => {
      const auth = new Headers(init?.headers).get("Authorization") ?? "";
      seenAuth.push(auth);
      return auth === "Bearer test-old"
        ? new Response(null, { status: 401 })
        : Response.json(JOB_1_ID);
    });
    fakeAuth.refreshSession.mockImplementation(async () => {
      sessionRef.current = makeFakeSession(USER_A_ID, "test-fresh");
      return { data: { session: sessionRef.current }, error: null };
    });
    const ticket = await initWeb(fetchImpl);
    const op = createStartGeocodeDatasetOpForTest();

    expect(await JobTransport.execute(op, ticket)).toEqual(
      SESSION_REFRESHED_REPLY,
    );
    expect(seenAuth).toEqual(["Bearer test-old"]);
    expect(fakeAuth.refreshSession).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("ready");

    expect(await JobTransport.execute(op, ticket)).toEqual({
      kind: "started",
      jobId: JOB_1_ID,
    });
    expect(seenAuth).toEqual(["Bearer test-old", "Bearer test-fresh"]);
  });

  it("suspends after one send when the rejected session cannot be refreshed", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    fakeAuth.refreshSession.mockResolvedValue({
      data: { session: null },
      error: new AuthApiError("invalid_grant", 400, "invalid_grant"),
    });
    const ticket = await initWeb(fetchImpl);

    expect(
      await JobTransport.execute(createStartGeocodeDatasetOpForTest(), ticket),
    ).toEqual(SESSION_REJECTED_REPLY);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });

  it("sends nothing when the owner changes during the platform check", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const ticket = await initWeb(fetchImpl);
    const platformGate = makeDeferred<"web">();
    configureWebTransport(fetchImpl, () => {
      return platformGate.promise;
    });

    const pending = JobTransport.execute(
      createStartGeocodeDatasetOpForTest(),
      ticket,
    );
    JobSession.observe("SIGNED_IN", USER_B_ID);
    platformGate.resolve("web");

    expect(await pending).toEqual(STALE_REPLY);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends nothing when the owner changes during the session read", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const ticket = await initWeb(fetchImpl);
    const sessionGate = makeDeferred<{
      data: { session: Session | null };
      error: null;
    }>();
    fakeAuth.getSession.mockClear();
    fakeAuth.getSession.mockReturnValueOnce(sessionGate.promise);

    const pending = JobTransport.execute(
      createStartGeocodeDatasetOpForTest(),
      ticket,
    );
    await vi.waitFor(() => {
      expect(fakeAuth.getSession).toHaveBeenCalledTimes(1);
    });
    await switchOwner();
    sessionGate.resolve({
      data: { session: makeFakeSession(USER_A_ID, "a-tok") },
      error: null,
    });

    expect(await pending).toEqual(STALE_REPLY);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("stays at one send when the owner changes during the 401 refresh", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 401 }));
    const ticket = await initWeb(fetchImpl);
    fakeAuth.refreshSession.mockImplementationOnce(async () => {
      await switchOwner();
      return {
        data: { session: makeFakeSession(USER_A_ID, "a-fresh") },
        error: null,
      };
    });

    expect(
      await JobTransport.execute(createStartGeocodeDatasetOpForTest(), ticket),
    ).toEqual(STALE_REPLY);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("does not send again when the reply is lost after the server accepted it", async () => {
    const acceptedBodies: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (_url, init) => {
      acceptedBodies.push(String(init?.body));
      throw new TypeError("connection reset");
    });
    const ticket = await initWeb(fetchImpl);

    expect(
      await JobTransport.execute(createStartGeocodeDatasetOpForTest(), ticket),
    ).toEqual({ kind: "failure", reason: "network", status: 0, data: null });
    expect(acceptedBodies).toHaveLength(1);
    expect(fakeAuth.refreshSession).not.toHaveBeenCalled();
  });

  it("sends the addresses that were agreed when the caller's list changes mid-request", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(JOB_1_ID));
    const ticket = await initWeb(fetchImpl);
    const op = createStartGeocodeDatasetOpForTest();

    const pending = JobTransport.execute(op, ticket);
    op.chains[0]!.addressKey = "changed";
    op.chains[0]!.levels.pop();
    await pending;

    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body))).toMatchObject(
      { p_chains: createStartGeocodeDatasetOpForTest().chains },
    );
  });

  it("routes a desktop start through one IPC request", async () => {
    const callIpcExecute = vi
      .fn<
        (request: Readonly<BackgroundJobExecuteRequest>) => Promise<JobReply>
      >()
      .mockResolvedValue({ kind: "started", jobId: JOB_1_ID });
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute,
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const op = createStartGeocodeDatasetOpForTest();

    expect(await JobTransport.execute(op, readReadyTicket())).toEqual({
      kind: "started",
      jobId: JOB_1_ID,
    });
    expect(callIpcExecute).toHaveBeenCalledTimes(1);
    expect(callIpcExecute.mock.calls[0]![0]).toStrictEqual({
      owner: { userId: USER_A_ID, generation: 1 },
      op,
    });
  });

  it("accepts a refreshed desktop session only as the answer to a start", async () => {
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute: async () => {
        return SESSION_REFRESHED_REPLY;
      },
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket = readReadyTicket();

    expect(
      await JobTransport.execute(createStartGeocodeDatasetOpForTest(), ticket),
    ).toEqual(SESSION_REFRESHED_REPLY);
    expect(await JobTransport.execute({ kind: "wake" }, ticket)).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("sends nothing from a desktop without a bridge", async () => {
    let isBridgeAvailable = true;
    const callIpcExecute = vi.fn<() => Promise<JobReply>>();
    const globalFetch = vi.spyOn(globalThis, "fetch");
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return isBridgeAvailable;
      },
      callIpcExecute,
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket = readReadyTicket();
    isBridgeAvailable = false;

    expect(
      await JobTransport.execute(createStartGeocodeDatasetOpForTest(), ticket),
    ).toEqual({ kind: "failure", reason: "session", status: 0, data: null });
    expect(callIpcExecute).not.toHaveBeenCalled();
    expect(globalFetch).not.toHaveBeenCalled();
  });

  it("rejects desktop replies that belong to another operation", async () => {
    const callIpcExecute = vi
      .fn<() => Promise<JobReply>>()
      .mockResolvedValueOnce({ kind: "rpcAccepted", data: null })
      .mockResolvedValueOnce({ kind: "started", jobId: JOB_1_ID });
    configureDesktopTransport({
      isBridgeAvailable: () => {
        return true;
      },
      callIpcExecute,
    });
    JobSession.observe("SIGNED_IN", USER_A_ID);
    await JobSession.recheck();
    const ticket = readReadyTicket();
    const invalidReply = {
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    };

    expect(
      await JobTransport.execute(createStartGeocodeDatasetOpForTest(), ticket),
    ).toEqual(invalidReply);
    expect(
      await JobTransport.execute({ kind: "cancel", jobId: JOB_1_ID }, ticket),
    ).toEqual(invalidReply);
  });
});
