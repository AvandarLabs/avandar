/*
 * End-to-end desktop wake tests exercising `createIpcServerApiClient` and a
 * pre-desktop `createBrowserServerApiClient` through real Bun-main handlers.
 */

import { format } from "node:util";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest";
import { __setIpcBridgeForTests } from "$/platform/ipc/client";
import { createBrowserServerApiClient } from "$/ServerApiClient/createBrowserServerApiClient";
import { createIpcServerApiClient } from "$/ServerApiClient/createIpcServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JobUnavailableError } from "$/ServerApiClient/jobs/JobTransport/JobTransport";
import { JobWakeError } from "$/ServerApiClient/JobWakeError";
import { SessionExpiredError } from "$/ServerApiClient/ServerApiSessionRefresher";
import {
  getEmailFromAuthRequestBody,
  makeDeferredGate,
  makeJsonResponse,
  makeOkTokenResponse,
} from "../../registerAuthHandlers/__tests__/registerAuthHandlers.fixtures";
import {
  makeDesktopApiHarness,
  makeThrowingBodyResponse,
  PRIVATE_SENTINEL,
  USER_A_ID,
  USER_B_ID,
} from "./registerServerApiHandlers.fixtures";

function _enableDesktopGlobals(): void {
  vi.stubGlobal("window", {
    __AVA_PLATFORM__: "desktop",
    __electrobunWebviewId: 1,
  });
}

async function _signInDesktop(userId = USER_A_ID): Promise<void> {
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
}

function _catchRejection(promise: Promise<unknown>): Promise<unknown> {
  return promise.catch((caught: unknown) => {
    return caught;
  });
}

describe("registerServerApiHandlers desktop wake adapter end to end", () => {
  beforeEach(() => {
    JobSession.__resetForTests();
    __setIpcBridgeForTests(undefined);
    _enableDesktopGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    JobSession.__resetForTests();
    __setIpcBridgeForTests(undefined);
  });

  it("returns null on HTTP 204 through createIpcServerApiClient with no body", async () => {
    const harness = makeDesktopApiHarness({
      apiFetch: async () => {
        return new Response(null, { status: 204 });
      },
    });
    await harness.signInUser(USER_A_ID);
    await _signInDesktop(USER_A_ID);
    const client = createIpcServerApiClient();
    const postWake = (): Promise<null> => {
      return client.invokeFunction<null>({
        route: "jobs/wake",
        method: "POST",
        body: JSON.stringify({ ignored: true }),
      });
    };

    expectTypeOf(postWake).returns.resolves.toEqualTypeOf<null>();
    expect(await postWake()).toBeNull();
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
    const [url, init] = harness.apiFetch.mock.calls[0]!;
    expect(String(url)).toBe("https://api.example.test/functions/v1/jobs/wake");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
  });

  it("preserves HTTP 502 without retrying, cause, or reading the error body", async () => {
    const readErrorBody = vi.fn();
    const harness = makeDesktopApiHarness({
      apiFetch: async () => {
        return makeThrowingBodyResponse({
          status: 502,
          onRead: readErrorBody,
        });
      },
    });
    await harness.signInUser(USER_A_ID);
    await _signInDesktop(USER_A_ID);

    const error = await _catchRejection(
      createIpcServerApiClient().invokeFunction({
        route: "jobs/wake",
        method: "POST",
      }),
    );

    expect(error).toBeInstanceOf(JobWakeError);
    expect(error).toMatchObject({ status: 502 });
    expect(error).not.toHaveProperty("cause");
    expect(readErrorBody).not.toHaveBeenCalled();
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
  });

  it("preserves HTTP 503 without retrying, cause, or reading the error body", async () => {
    const readErrorBody = vi.fn();
    const harness = makeDesktopApiHarness({
      apiFetch: async () => {
        return makeThrowingBodyResponse({
          status: 503,
          onRead: readErrorBody,
        });
      },
    });
    await harness.signInUser(USER_A_ID);
    await _signInDesktop(USER_A_ID);

    const error = await _catchRejection(
      createIpcServerApiClient().invokeFunction({
        route: "jobs/wake",
        method: "POST",
      }),
    );

    expect(error).toBeInstanceOf(JobWakeError);
    expect(error).toMatchObject({ status: 503 });
    expect(error).not.toHaveProperty("cause");
    expect(readErrorBody).not.toHaveBeenCalled();
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
  });

  it("maps network throw and caller abort to status 0 without suspending session", async () => {
    const harness = makeDesktopApiHarness({
      apiFetch: async () => {
        throw new Error(PRIVATE_SENTINEL);
      },
    });
    await harness.signInUser(USER_A_ID);
    await _signInDesktop(USER_A_ID);
    const client = createIpcServerApiClient();

    const netErr = await _catchRejection(
      client.invokeFunction({ route: "jobs/wake", method: "POST" }),
    );
    const controller = new AbortController();
    controller.abort();
    const abortErr = await _catchRejection(
      client.invokeFunction({
        route: "jobs/wake",
        method: "POST",
        signal: controller.signal,
      }),
    );

    expect(netErr).toMatchObject({ name: "JobWakeError", status: 0 });
    expect(abortErr).toMatchObject({ name: "JobWakeError", status: 0 });
    expect(netErr).not.toHaveProperty("cause");
    expect(String(netErr)).not.toContain(PRIVATE_SENTINEL);
    expect(JobSession.getSnapshot().state).toBe("ready");
  });

  it("sanitizes unreadable error bodies with failing body disposal across IPC", async () => {
    const readErrorBody = vi.fn();
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    let seq = 0;
    const harness = makeDesktopApiHarness({
      apiFetch: async () => {
        seq += 1;
        return makeThrowingBodyResponse({
          status: seq === 1 ? 502 : 503,
          cancelMode: seq === 1 ? "syncThrow" : "reject",
          onRead: readErrorBody,
        });
      },
    });
    await harness.signInUser(USER_A_ID);
    await _signInDesktop(USER_A_ID);
    const client = createIpcServerApiClient();

    const err502 = await _catchRejection(
      client.invokeFunction({ route: "jobs/wake", method: "POST" }),
    );
    const err503 = await _catchRejection(
      client.invokeFunction({ route: "jobs/wake", method: "POST" }),
    );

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
    expect(`${String(err502)}${String(err503)}\n${logs}`).not.toContain(
      PRIVATE_SENTINEL,
    );
  });

  it("cancels initial 401 before main refresh, rotates bearer, and fails SessionExpiredError on second 401", async () => {
    const order: string[] = [];
    const authorizationSequence: string[] = [];
    let authSeq = 0;
    const cancelInitial401 = vi.fn(() => {
      order.push("cancel");
    });
    const harness = makeDesktopApiHarness({
      authFetch: async (url) => {
        authSeq += 1;
        if (url.includes("grant_type=refresh_token")) {
          order.push("refresh");
        }
        return makeJsonResponse(
          makeOkTokenResponse({
            userId: USER_A_ID,
            accessToken: authSeq === 1 ? "test-old" : "test-fresh",
          }).body,
        );
      },
      apiFetch: async (_url, init) => {
        authorizationSequence.push(
          new Headers(init?.headers).get("Authorization") ?? "",
        );
        return makeThrowingBodyResponse({
          status: 401,
          onCancel:
            authorizationSequence.length === 1 ? cancelInitial401 : undefined,
        });
      },
    });
    await harness.signInUser(USER_A_ID);
    await _signInDesktop(USER_A_ID);

    await expect(
      createIpcServerApiClient().invokeFunction({
        route: "jobs/wake",
        method: "POST",
      }),
    ).rejects.toBeInstanceOf(SessionExpiredError);
    expect(order).toEqual(["cancel", "refresh"]);
    expect(authorizationSequence).toEqual([
      "Bearer test-old",
      "Bearer test-fresh",
    ]);
    expect(harness.apiFetch).toHaveBeenCalledTimes(2);
    expect(JobSession.getSnapshot().state).toBe("suspended");
  });

  it("routes pre-desktop browser adapter through IPC, isolates A->B switch, and rejects signed-out without 503", async () => {
    vi.unstubAllGlobals();
    const retainedBrowserClient = createBrowserServerApiClient();
    const rendererFetchSpy = vi.spyOn(globalThis, "fetch");
    _enableDesktopGlobals();

    const refreshGate = makeDeferredGate();
    const harness = makeDesktopApiHarness({
      authFetch: async (url, init) => {
        if (url.includes("grant_type=refresh_token")) {
          refreshGate.start.resolve();
          await refreshGate.done.promise;
          return makeJsonResponse();
        }
        const userId = getEmailFromAuthRequestBody(init.body).startsWith(
          USER_B_ID,
        )
          ? USER_B_ID
          : USER_A_ID;
        return makeJsonResponse(
          makeOkTokenResponse({ userId, accessToken: `tok-${userId}` }).body,
        );
      },
      apiFetch: async () => {
        return new Response(null, { status: 401 });
      },
    });

    JobSession.observe("SIGNED_OUT", undefined);
    const signedOutErr = await _catchRejection(
      createIpcServerApiClient().invokeFunction({
        route: "jobs/wake",
        method: "POST",
      }),
    );
    expect(signedOutErr).toBeInstanceOf(JobUnavailableError);
    expect(signedOutErr).not.toMatchObject({ status: 503 });

    await harness.signInUser(USER_A_ID);
    await _signInDesktop(USER_A_ID);
    const pending = retainedBrowserClient.invokeFunction({
      route: "jobs/wake",
      method: "POST",
    });
    await refreshGate.start.promise;
    JobSession.beginTransition();
    await harness.signInUser(USER_B_ID);
    await _signInDesktop(USER_B_ID);
    refreshGate.done.resolve();

    expect(await _catchRejection(pending)).toBeInstanceOf(JobUnavailableError);
    expect(rendererFetchSpy).not.toHaveBeenCalled();
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "desktop", userId: USER_B_ID },
    });
  });
});
