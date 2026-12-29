/*
 * Browser wake transport tests through `createBrowserServerApiClient`:
 * separate cases for 204, 502, 503, network/abort status 0, unreadable body
 * disposal, 401 refresh/retry, A->B fencing, and retained desktop adapters.
 */

import { format } from "node:util";
import { AuthApiError } from "@supabase/supabase-js";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import { createBrowserServerApiClient } from "$/ServerApiClient/createBrowserServerApiClient.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import { JobUnavailableError } from "$/ServerApiClient/jobs/JobTransport/JobTransport.ts";
import { JobWakeError } from "$/ServerApiClient/JobWakeError.ts";
import {
  ServerApiSessionRefresher,
  SessionExpiredError,
} from "$/ServerApiClient/ServerApiSessionRefresher.ts";

const USER_A_ID = "11111111-1111-4111-8111-111111111111";
const USER_B_ID = "22222222-2222-4222-8222-222222222222";
const PRIVATE_SENTINEL = "synthetic-private-wake-token-and-body";

const { fakeDbClient } = vi.hoisted(() => {
  return {
    fakeDbClient: {
      functions: { invoke: vi.fn() },
      auth: { getSession: vi.fn(), refreshSession: vi.fn() },
    },
  };
});

vi.mock("$/db/supabase/AvaSupabase.ts", () => {
  return { AvaSupabase: { db: () => fakeDbClient } };
});
vi.mock("$/env/getSupabaseApiUrl.ts", () => {
  return { getSupabaseApiUrl: () => "https://api.example.test" };
});
vi.mock("$/env/getSupabaseApiKey.ts", () => {
  return { getSupabaseApiKey: () => "test-anon-key" };
});

type FakeSession = {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user: { id: string };
};

function _makeSession(userId: string, token: string): FakeSession {
  return {
    access_token: token,
    refresh_token: `refresh-${token}`,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: userId },
  };
}

function _makeStreamResponse(options: {
  status: number;
  cancelMode?: "resolve" | "reject" | "syncThrow";
  onCancel?: () => void;
  onRead?: () => void;
}): Response {
  const { status, cancelMode = "resolve", onCancel, onRead } = options;
  const stream = new ReadableStream({
    start: (controller) => {
      controller.enqueue(new TextEncoder().encode(PRIVATE_SENTINEL));
    },
    cancel: () => {
      onCancel?.();
      if (cancelMode === "syncThrow") {
        throw new Error(`sync-cancel:${PRIVATE_SENTINEL}`);
      }
      if (cancelMode === "reject") {
        return Promise.reject(new Error(`async-cancel:${PRIVATE_SENTINEL}`));
      }
      return undefined;
    },
  });
  const response = new Response(status === 204 ? null : stream, { status });
  vi.spyOn(response, "text").mockImplementation(() => {
    onRead?.();
    return Promise.reject(new Error(`text:${PRIVATE_SENTINEL}`));
  });
  vi.spyOn(response, "json").mockImplementation(() => {
    onRead?.();
    return Promise.reject(new Error(`json:${PRIVATE_SENTINEL}`));
  });
  return response;
}

async function _signInWeb(
  sessionRef: { current: FakeSession | null },
  userId = USER_A_ID,
  token = "test-old",
): Promise<void> {
  sessionRef.current = _makeSession(userId, token);
  fakeDbClient.auth.getSession.mockImplementation(async () => {
    return { data: { session: sessionRef.current }, error: null };
  });
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
}

function _invokeWake(
  client = createBrowserServerApiClient(),
  extra: { method?: "POST" | "GET"; signal?: AbortSignal; body?: string } = {},
): Promise<null> {
  return client.invokeFunction<null>({
    route: "jobs/wake",
    method: extra.method ?? "POST",
    signal: extra.signal,
    body: extra.body,
  });
}

function _catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => {
    return caught;
  });
}

describe("createBrowserServerApiClient jobs/wake", () => {
  beforeEach(() => {
    JobSession.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
    __setIpcBridgeForTests(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    JobSession.__resetForTests();
    ServerApiSessionRefresher.setOnExpired(undefined);
    __setIpcBridgeForTests(undefined);
  });

  it("posts authenticated wake with no body and returns null on 204", async () => {
    await _signInWeb({ current: null });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const postWake = (): Promise<null> => {
      return _invokeWake(undefined, { body: JSON.stringify({ ignored: true }) });
    };
    expectTypeOf(postWake).returns.resolves.toEqualTypeOf<null>();
    expect(await postWake()).toBeNull();
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe("https://api.example.test/functions/v1/jobs/wake");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-old");
    expect(new Headers(init?.headers).has("Content-Type")).toBe(false);
  });

  it("preserves HTTP 502 without retrying or reading the error body", async () => {
    await _signInWeb({ current: null });
    const readErrorBody = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      _makeStreamResponse({ status: 502, onRead: readErrorBody }),
    );
    const error = await _catchRejection(_invokeWake());
    expect(error).toBeInstanceOf(JobWakeError);
    expect(error).toMatchObject({ status: 502 });
    expect(error).not.toHaveProperty("cause");
    expect(readErrorBody).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("preserves HTTP 503 without retrying or reading the error body", async () => {
    await _signInWeb({ current: null });
    const readErrorBody = vi.fn();
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      _makeStreamResponse({ status: 503, onRead: readErrorBody }),
    );
    const error = await _catchRejection(_invokeWake());
    expect(error).toBeInstanceOf(JobWakeError);
    expect(error).toMatchObject({ status: 503 });
    expect(error).not.toHaveProperty("cause");
    expect(readErrorBody).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("maps network throw and aborted signal to status 0 without suspending session", async () => {
    await _signInWeb({ current: null });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error(PRIVATE_SENTINEL));
    const netErr = await _catchRejection(_invokeWake());
    const controller = new AbortController();
    controller.abort();
    const abortErr = await _catchRejection(
      _invokeWake(undefined, { signal: controller.signal }),
    );

    expect(netErr).toMatchObject({ name: "JobWakeError", status: 0 });
    expect(abortErr).toMatchObject({ name: "JobWakeError", status: 0 });
    expect(netErr).not.toHaveProperty("cause");
    expect(String(netErr)).not.toContain(PRIVATE_SENTINEL);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("sanitizes unreadable bodies even when stream cancel throws or rejects", async () => {
    await _signInWeb({ current: null });
    const readErrorBody = vi.fn();
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        _makeStreamResponse({ status: 502, cancelMode: "syncThrow", onRead: readErrorBody }),
      )
      .mockResolvedValueOnce(
        _makeStreamResponse({ status: 503, cancelMode: "reject", onRead: readErrorBody }),
      );
    const err502 = await _catchRejection(_invokeWake());
    const err503 = await _catchRejection(_invokeWake());

    expect(err502).toMatchObject({ status: 502 });
    expect(err503).toMatchObject({ status: 503 });
    expect(readErrorBody).not.toHaveBeenCalled();
    const logs = spies
      .flatMap((spy) => {
        return spy.mock.calls.map((call) => {
          return format(...call);
        });
      })
      .join("\n");
    expect(`${String(err502)}${String(err503)}\n${logs}`).not.toContain(PRIVATE_SENTINEL);
  });

  it("cancels initial 401 before refresh, rotates bearer, and fails SessionExpiredError on second 401", async () => {
    const sessionRef = { current: null as FakeSession | null };
    await _signInWeb(sessionRef);
    const order: string[] = [];
    const authorizationSequence: string[] = [];
    const cancelInitial401 = vi.fn(() => {
      order.push("cancel");
    });
    const refresh = fakeDbClient.auth.refreshSession.mockImplementationOnce(async () => {
      order.push("refresh");
      sessionRef.current = _makeSession(USER_A_ID, "test-fresh");
      return { data: { session: sessionRef.current, user: sessionRef.current.user }, error: null };
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (_u, init) => {
      authorizationSequence.push(new Headers(init?.headers).get("Authorization") ?? "");
      return _makeStreamResponse({
        status: 401,
        onCancel: authorizationSequence.length === 1 ? cancelInitial401 : undefined,
      });
    });

    await expect(_invokeWake()).rejects.toBeInstanceOf(SessionExpiredError);
    expect(order).toEqual(["cancel", "refresh"]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(authorizationSequence).toEqual(["Bearer test-old", "Bearer test-fresh"]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });

  it("isolates A->B switch during refresh and blocks signed-out, non-POST, and retained desktop calls", async () => {
    const sessionRef = { current: null as FakeSession | null };
    await _signInWeb(sessionRef, USER_A_ID, "test-old");
    const expireNewAccount = vi.fn();
    ServerApiSessionRefresher.setOnExpired(expireNewAccount);
    let resolveRefresh!: () => void;
    const refreshStarted = new Promise<void>((resolve) => {
      fakeDbClient.auth.refreshSession.mockImplementationOnce(() => {
        resolve();
        return new Promise((done) => {
          resolveRefresh = () => {
            done({
              data: { session: null, user: null },
              error: new AuthApiError("Invalid Refresh Token", 400, "invalid"),
            });
          };
        });
      });
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    const retainedClient = createBrowserServerApiClient();

    const pending = _invokeWake(retainedClient);
    await refreshStarted;
    sessionRef.current = _makeSession(USER_B_ID, "test-b");
    JobSession.beginTransition();
    JobSession.observe("SIGNED_IN", USER_B_ID);
    await JobSession.recheck();
    resolveRefresh();

    expect(await _catchRejection(pending)).toBeInstanceOf(JobUnavailableError);
    expect(expireNewAccount).not.toHaveBeenCalled();

    JobSession.observe("SIGNED_OUT", undefined);
    const signedOutErr = await _catchRejection(_invokeWake(retainedClient));
    expect(signedOutErr).toBeInstanceOf(JobUnavailableError);
    expect(signedOutErr).not.toMatchObject({ status: 503 });
    expect(
      await _catchRejection(_invokeWake(retainedClient, { method: "GET" })),
    ).toMatchObject({ name: "JobWakeError", status: 0 });

    vi.stubGlobal("window", { __AVA_PLATFORM__: "desktop", __electrobunWebviewId: 1 });
    expect(await _catchRejection(_invokeWake(retainedClient))).toBeInstanceOf(
      JobUnavailableError,
    );
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
  });
});
