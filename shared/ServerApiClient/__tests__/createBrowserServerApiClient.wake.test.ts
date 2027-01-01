/*
 * Browser wake transport tests through `createBrowserServerApiClient`:
 * separate cases for 204, 502, 503, network/abort status 0, unreadable body
 * disposal, 401 refresh/retry, A->B fencing, and retained desktop adapters.
 */

import { format } from "node:util";
import { AuthApiError } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import { createBrowserServerApiClient } from "$/ServerApiClient/createBrowserServerApiClient.ts";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession.ts";
import {
  makeDeferred,
  makeFakeSession,
  USER_A_ID,
  USER_B_ID,
} from "$/ServerApiClient/jobs/JobTransport/__tests__/JobTransport.fixtures.ts";
import { JobUnavailableError } from "$/ServerApiClient/JobUnavailableError.ts";
import { JobWakeError } from "$/ServerApiClient/JobWakeError.ts";
import {
  ServerApiSessionRefresher,
  SessionExpiredError,
} from "$/ServerApiClient/ServerApiSessionRefresher.ts";
import type { ServerApiClient } from "$/platform/types/ServerApiClient.types.ts";
import type { Session } from "@supabase/supabase-js";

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
  return {
    AvaSupabase: {
      db: () => {
        return fakeDbClient;
      },
    },
  };
});
vi.mock("$/env/getSupabaseApiUrl.ts", () => {
  return {
    getSupabaseApiUrl: () => {
      return "https://api.example.test";
    },
  };
});
vi.mock("$/env/getSupabaseApiKey.ts", () => {
  return {
    getSupabaseApiKey: () => {
      return "test-anon-key";
    },
  };
});

function _makeStreamResponse(options: {
  status: number;
  cancelMode?: "resolve" | "reject" | "syncThrow";
  onCancel?: () => void;
  onRead?: () => void;
}): Response {
  const { status, cancelMode = "resolve", onCancel, onRead } = options;
  const stream = new ReadableStream({
    start: (ctrl) => {
      ctrl.enqueue(new TextEncoder().encode(PRIVATE_SENTINEL));
    },
    cancel: () => {
      onCancel?.();
      if (cancelMode === "syncThrow") {
        throw new Error(`sync-cancel:${PRIVATE_SENTINEL}`);
      }
      return cancelMode === "reject"
        ? Promise.reject(new Error(`async-cancel:${PRIVATE_SENTINEL}`))
        : undefined;
    },
  });
  const res = new Response(status === 204 ? null : stream, { status });
  const failRead = () => {
    onRead?.();
    return Promise.reject(new Error(`read:${PRIVATE_SENTINEL}`));
  };
  vi.spyOn(res, "text").mockImplementation(failRead);
  vi.spyOn(res, "json").mockImplementation(failRead);
  return res;
}

async function _signInWeb(
  options: {
    sessionRef?: { current: Session | null };
    userId?: string;
    token?: string;
  } = {},
): Promise<void> {
  const userId = options.userId ?? USER_A_ID;
  const token = options.token ?? "test-old";
  const sessionRef = options.sessionRef ?? { current: null };
  sessionRef.current = makeFakeSession(userId, token);
  fakeDbClient.auth.getSession.mockImplementation(async () => {
    return { data: { session: sessionRef.current }, error: null };
  });
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
}

function _invokeWake(
  options: {
    client?: ServerApiClient;
    method?: "POST" | "GET";
    signal?: AbortSignal;
    body?: string;
  } = {},
): Promise<null> {
  const client = options.client ?? createBrowserServerApiClient();
  return client.invokeFunction<null>({
    route: "jobs/wake",
    method: options.method ?? "POST",
    signal: options.signal,
    body: options.body,
  });
}

function _catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => {
    return caught;
  });
}

function _resetSingletons(): void {
  JobSession.__resetForTests();
  ServerApiSessionRefresher.setOnExpired(undefined);
  __setIpcBridgeForTests(undefined);
}

describe("createBrowserServerApiClient jobs/wake", () => {
  beforeEach(_resetSingletons);
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    _resetSingletons();
  });

  it("posts authenticated wake with no body and returns null", async () => {
    await _signInWeb();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const postWake = (): Promise<null> => {
      return _invokeWake({ body: JSON.stringify({ ignored: true }) });
    };
    expect(await postWake()).toBeNull();
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0]!;
    expect(String(url)).toBe("https://api.example.test/functions/v1/jobs/wake");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer test-old");
    expect(headers.has("Content-Type")).toBe(false);
  });

  it.each([502, 503])(
    "preserves HTTP %i without retrying or reading error body",
    async (status) => {
      await _signInWeb();
      const onRead = vi.fn();
      const fetchSpy = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(_makeStreamResponse({ status, onRead }));
      const error = await _catchRejection(_invokeWake());
      expect(error).toBeInstanceOf(JobWakeError);
      expect(error).toMatchObject({ status });
      expect(error).not.toHaveProperty("cause");
      expect(onRead).not.toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    },
  );

  it("maps network and abort failures to status 0 cleanly", async () => {
    await _signInWeb();
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new Error(PRIVATE_SENTINEL));
    const netErr = await _catchRejection(_invokeWake());
    const controller = new AbortController();
    controller.abort();
    const abortErr = await _catchRejection(
      _invokeWake({ signal: controller.signal }),
    );
    expect(netErr).toMatchObject({ name: "JobWakeError", status: 0 });
    expect(abortErr).toMatchObject({ name: "JobWakeError", status: 0 });
    expect(netErr).not.toHaveProperty("cause");
    expect(String(netErr)).not.toContain(PRIVATE_SENTINEL);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("sanitizes unreadable bodies when stream cancel fails", async () => {
    await _signInWeb();
    const onRead = vi.fn();
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        _makeStreamResponse({ status: 502, cancelMode: "syncThrow", onRead }),
      )
      .mockResolvedValueOnce(
        _makeStreamResponse({ status: 503, cancelMode: "reject", onRead }),
      );
    const [err502, err503] = await Promise.all([
      _catchRejection(_invokeWake()),
      _catchRejection(_invokeWake()),
    ]);
    expect(err502).toMatchObject({ status: 502 });
    expect(err503).toMatchObject({ status: 503 });
    expect(onRead).not.toHaveBeenCalled();
    const logs = spies
      .flatMap((spy) => {
        return spy.mock.calls.map((call) => {
          return format(...call);
        });
      })
      .join("\n");
    expect(`${String(err502)}${String(err503)}\n${logs}`).not.toContain(
      PRIVATE_SENTINEL,
    );
  });

  it("cancels initial 401, refreshes, and fails on second 401", async () => {
    const sessionRef = { current: null as Session | null };
    await _signInWeb({ sessionRef });
    const order: string[] = [];
    const authHeaders: string[] = [];
    const cancelFirst = vi.fn(() => {
      order.push("cancel");
    });
    const refresh = fakeDbClient.auth.refreshSession.mockImplementationOnce(
      async () => {
        order.push("refresh");
        const rotated = makeFakeSession(USER_A_ID, "test-fresh");
        sessionRef.current = rotated;
        return { data: { session: rotated, user: rotated.user }, error: null };
      },
    );
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (_u, init) => {
        authHeaders.push(new Headers(init?.headers).get("Authorization") ?? "");
        const onCancel = authHeaders.length === 1 ? cancelFirst : undefined;
        return _makeStreamResponse({ status: 401, onCancel });
      });
    await expect(_invokeWake()).rejects.toBeInstanceOf(SessionExpiredError);
    expect(order).toEqual(["cancel", "refresh"]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(authHeaders).toEqual(["Bearer test-old", "Bearer test-fresh"]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });

  it("rejects a wake whose 401 refresh spans an account switch without expiring the new account", async () => {
    const sessionRef = { current: null as Session | null };
    await _signInWeb({ sessionRef, userId: USER_A_ID, token: "test-old" });
    const expireNewAccount = vi.fn();
    ServerApiSessionRefresher.setOnExpired(expireNewAccount);
    const refreshStarted = makeDeferred();
    const refreshGate = makeDeferred();
    fakeDbClient.auth.refreshSession.mockImplementationOnce(async () => {
      refreshStarted.resolve();
      await refreshGate.promise;
      return {
        data: { session: null, user: null },
        error: new AuthApiError("Invalid Refresh Token", 400, "invalid"),
      };
    });
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 401 }));
    const retained = createBrowserServerApiClient();
    const pending = _invokeWake({ client: retained });
    await refreshStarted.promise;
    sessionRef.current = makeFakeSession(USER_B_ID, "test-b");
    JobSession.beginTransition();
    JobSession.observe("SIGNED_IN", USER_B_ID);
    await JobSession.recheck();
    refreshGate.resolve();
    expect(await _catchRejection(pending)).toBeInstanceOf(JobUnavailableError);
    expect(expireNewAccount).not.toHaveBeenCalled();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("rejects wakes from a desktop page, while signed out, or with GET without fetching", async () => {
    const sessionRef = { current: null as Session | null };
    await _signInWeb({ sessionRef, userId: USER_A_ID, token: "test-old" });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const retained = createBrowserServerApiClient();
    vi.stubGlobal("window", {
      __AVA_PLATFORM__: "desktop",
      __electrobunWebviewId: 1,
    });
    expect(
      await _catchRejection(_invokeWake({ client: retained })),
    ).toMatchObject({ name: "JobUnavailableError", reason: "stale" });
    vi.unstubAllGlobals();

    JobSession.observe("SIGNED_OUT", undefined);
    const outErr = await _catchRejection(_invokeWake({ client: retained }));
    expect(outErr).toBeInstanceOf(JobUnavailableError);
    expect(outErr).not.toMatchObject({ status: 503 });
    expect(
      await _catchRejection(_invokeWake({ client: retained, method: "GET" })),
    ).toMatchObject({ name: "JobWakeError", status: 0 });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fakeDbClient.functions.invoke).not.toHaveBeenCalled();
  });
});
