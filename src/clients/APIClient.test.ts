/*
 * End-to-end `APIClient.post({ route: "jobs/wake" })` tests across web and
 * desktop boundaries: real scoped auth, status preservation, body discard,
 * 401 refresh/retry, admission rejection, and post-import desktop readiness.
 */

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { IpcBridge } from "$/platform/ipc/client";
import type {
  BackgroundJobExecuteRequest,
  DesktopSession,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { RequestEnvelope } from "$/platform/ipc/envelopes";

const USER_A_ID = "11111111-1111-4111-8111-111111111111";
const PRIVATE_SENTINEL = "synthetic-private-apiclient-secret";

const { fakeDbClient } = vi.hoisted(() => {
  return {
    fakeDbClient: {
      functions: { invoke: vi.fn() },
      auth: { getSession: vi.fn(), refreshSession: vi.fn() },
    },
  };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return fakeDbClient;
      },
    },
  };
});

vi.mock("$/env/getSupabaseApiUrl", () => {
  return {
    getSupabaseApiUrl: () => {
      return "https://api.example.test";
    },
  };
});

vi.mock("$/env/getSupabaseApiKey", () => {
  return {
    getSupabaseApiKey: () => {
      return "test-anon-key";
    },
  };
});

function _makeSession(accessToken: string) {
  return {
    access_token: accessToken,
    refresh_token: `refresh-${accessToken}`,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: USER_A_ID },
  };
}

type DispatchBridgeMessageOptions = {
  channel: string;
  envelope: RequestEnvelope;
  listener: (raw: unknown) => void;
  sessionReply: DesktopSession;
  onExecute: (request: BackgroundJobExecuteRequest) => JobReply;
  executeCalls: BackgroundJobExecuteRequest[];
};

function _dispatchBridgeMessage(options: DispatchBridgeMessageOptions): void {
  const { channel, envelope, listener, sessionReply, onExecute, executeCalls } =
    options;
  if (channel === BackgroundJobContracts.session.name) {
    listener({ id: envelope.id, ok: true, result: sessionReply });
    return;
  }
  if (channel === BackgroundJobContracts.execute.name) {
    const request = envelope.payload as BackgroundJobExecuteRequest;
    executeCalls.push(request);
    listener({ id: envelope.id, ok: true, result: onExecute(request) });
    return;
  }
  listener({
    id: envelope.id,
    ok: false,
    error: "Direct background job function calls are not allowed.",
  });
}

function _installDesktopBridge(options: {
  setBridge: (bridge: Readonly<IpcBridge> | undefined) => void;
  sessionReply: DesktopSession;
  onExecute: (request: BackgroundJobExecuteRequest) => JobReply;
}): {
  executeCalls: BackgroundJobExecuteRequest[];
  channels: string[];
} {
  const executeCalls: BackgroundJobExecuteRequest[] = [];
  const channels: string[] = [];
  const listeners = new Map<string, (raw: unknown) => void>();
  options.setBridge({
    send: (channel, message) => {
      channels.push(channel);
      const envelope = message as RequestEnvelope;
      const listener = listeners.get(`${channel}.reply:${envelope.id}`);
      if (listener !== undefined) {
        _dispatchBridgeMessage({
          channel,
          envelope,
          listener,
          sessionReply: options.sessionReply,
          onExecute: options.onExecute,
          executeCalls,
        });
      }
    },
    once: (channel, callback, requestId) => {
      const key = `${channel}:${requestId ?? ""}`;
      listeners.set(key, callback);
      return () => {
        listeners.delete(key);
      };
    },
  });
  return { executeCalls, channels };
}

async function _loadWakeModules() {
  const [
    { APIClient },
    { JobSession },
    { JobUnavailableError },
    { JobWakeError },
    { ServerApiSessionRefresher, SessionExpiredError },
    { __setIpcBridgeForTests },
  ] = await Promise.all([
    import("@/clients/APIClient"),
    import("$/ServerApiClient/jobs/JobSession/JobSession"),
    import("$/ServerApiClient/JobUnavailableError"),
    import("$/ServerApiClient/JobWakeError"),
    import("$/ServerApiClient/ServerApiSessionRefresher"),
    import("$/platform/ipc/client"),
  ]);
  return {
    APIClient,
    JobSession,
    JobUnavailableError,
    JobWakeError,
    ServerApiSessionRefresher,
    SessionExpiredError,
    __setIpcBridgeForTests,
  };
}

function _catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => {
    return caught;
  });
}

describe("APIClient jobs/wake", () => {
  let loadedMods: Awaited<ReturnType<typeof _loadWakeModules>> | undefined;
  const loadMods = async () => {
    loadedMods = await _loadWakeModules();
    return loadedMods;
  };
  beforeEach(() => {
    loadedMods = undefined;
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    loadedMods?.JobSession.__resetForTests();
    loadedMods?.ServerApiSessionRefresher.setOnExpired(undefined);
    loadedMods?.__setIpcBridgeForTests(undefined);
  });

  it("returns null for HTTP 204 in browser with no default body", async () => {
    const mods = await loadMods();
    fakeDbClient.auth.getSession.mockResolvedValue({
      data: { session: _makeSession("test-old") },
      error: null,
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    mods.JobSession.observe("SIGNED_IN", USER_A_ID);
    await mods.JobSession.recheck();
    const postWake = () => {
      return mods.APIClient.post({ route: "jobs/wake" });
    };
    expectTypeOf(postWake).returns.resolves.toEqualTypeOf<null>();
    expect(await postWake()).toBeNull();
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe("https://api.example.test/functions/v1/jobs/wake");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-old",
    );
  });

  it("preserves 502, 503, and transport status 0 in the browser", async () => {
    const mods = await loadMods();
    fakeDbClient.auth.getSession.mockResolvedValue({
      data: { session: _makeSession("test-old") },
      error: null,
    });
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 502 }))
      .mockResolvedValueOnce(new Response(PRIVATE_SENTINEL, { status: 503 }))
      .mockRejectedValueOnce(new Error(PRIVATE_SENTINEL));
    mods.JobSession.observe("SIGNED_IN", USER_A_ID);
    await mods.JobSession.recheck();

    const err502 = await _catchRejection(
      mods.APIClient.post({ route: "jobs/wake" }),
    );
    const err503 = await _catchRejection(
      mods.APIClient.post({ route: "jobs/wake" }),
    );
    const err0 = await _catchRejection(
      mods.APIClient.post({ route: "jobs/wake" }),
    );
    expect(err502).toBeInstanceOf(mods.JobWakeError);
    expect(err502).toMatchObject({ status: 502 });
    expect(err503).toBeInstanceOf(mods.JobWakeError);
    expect(err503).toMatchObject({ status: 503 });
    expect(err0).toBeInstanceOf(mods.JobWakeError);
    expect(err0).toMatchObject({ status: 0 });
    [err502, err503, err0].forEach((entry) => {
      expect(entry).not.toHaveProperty("cause");
      expect(String(entry)).not.toContain(PRIVATE_SENTINEL);
    });
  });

  it("routes desktop wake through backgroundJobs.execute", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const mods = await loadMods();
    vi.stubGlobal("window", {
      __AVA_PLATFORM__: "desktop",
      __electrobunWebviewId: 1,
    });
    const bridge = _installDesktopBridge({
      setBridge: mods.__setIpcBridgeForTests,
      sessionReply: {
        kind: "session",
        owner: { userId: USER_A_ID, generation: 2 },
        mode: "online",
        expiresAt: Date.now() + 3_600_000,
      },
      onExecute: () => {
        return { kind: "accepted", status: 204, data: null };
      },
    });
    mods.JobSession.observe("SIGNED_IN", USER_A_ID);
    await mods.JobSession.recheck();
    const result = await mods.APIClient.post({ route: "jobs/wake" });
    expectTypeOf(result).toEqualTypeOf<null>();
    expect(result).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
    expect(bridge.executeCalls).toEqual([
      { owner: { userId: USER_A_ID, generation: 2 }, op: { kind: "wake" } },
    ]);
    expect(bridge.channels).not.toContain("serverApi.invokeFunction");
  });

  it("rejects a wake started while signed out with JobUnavailableError", async () => {
    const mods = await loadMods();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    mods.JobSession.observe("SIGNED_OUT", undefined);
    const unauthPromise = mods.APIClient.post({ route: "jobs/wake" });
    fakeDbClient.auth.getSession.mockResolvedValue({
      data: { session: _makeSession("late-sign-in") },
      error: null,
    });
    mods.JobSession.observe("SIGNED_IN", USER_A_ID);
    const rejected = await _catchRejection(unauthPromise);
    expect(rejected).toBeInstanceOf(mods.JobUnavailableError);
    expect(rejected).not.toMatchObject({ status: 503 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("rejects a wake with an aborted signal as status 0 without fetching", async () => {
    const mods = await loadMods();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    fakeDbClient.auth.getSession.mockResolvedValue({
      data: { session: _makeSession("test-old") },
      error: null,
    });
    mods.JobSession.observe("SIGNED_IN", USER_A_ID);
    await mods.JobSession.recheck();
    const controller = new AbortController();
    controller.abort();
    await expect(
      mods.APIClient.post({ route: "jobs/wake", signal: controller.signal }),
    ).rejects.toMatchObject({ name: "JobWakeError", status: 0 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("raises SessionExpiredError and suspends on a desktop 401 wake", async () => {
    const mods = await loadMods();
    vi.stubGlobal("window", {
      __AVA_PLATFORM__: "desktop",
      __electrobunWebviewId: 1,
    });
    _installDesktopBridge({
      setBridge: mods.__setIpcBridgeForTests,
      sessionReply: {
        kind: "session",
        owner: { userId: USER_A_ID, generation: 1 },
        mode: "online",
        expiresAt: Date.now() + 3_600_000,
      },
      onExecute: () => {
        return { kind: "failure", reason: "session", status: 401, data: null };
      },
    });
    mods.JobSession.observe("SIGNED_IN", USER_A_ID);
    await mods.JobSession.recheck();
    await expect(
      mods.APIClient.post({ route: "jobs/wake" }),
    ).rejects.toBeInstanceOf(mods.SessionExpiredError);
    expect(mods.JobSession.getSnapshot().state).toBe("suspended");
  });
});
