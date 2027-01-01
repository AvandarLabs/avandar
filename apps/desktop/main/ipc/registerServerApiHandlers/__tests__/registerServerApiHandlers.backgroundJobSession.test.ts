/*
 * Unit tests for backgroundJobs.session inspect/recover, cancel refusal and
 * unreadable body sanitization, handler error containment, and forged replies.
 */

import { format } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests, callIpc } from "$/platform/ipc/client";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts";
import {
  expectSessionOwner,
  makeCachedKeychainEntries,
  makeJsonResponse,
  makeOkTokenResponse,
} from "../../registerAuthHandlers/__tests__/registerAuthHandlers.fixtures";
import {
  JOB_1_ID,
  makeDesktopApiHarness,
  makeThrowingBodyResponse,
  PRIVATE_SENTINEL,
  USER_A_ID,
  USER_B_ID,
} from "./registerServerApiHandlers.fixtures";
import type { BackgroundJobSessionRequest } from "$/platform/ipc/contracts/BackgroundJobContracts";

describe("registerServerApiHandlers background job session and boundaries", () => {
  afterEach(() => {
    __setIpcBridgeForTests(undefined);
  });

  it("inspect returns non-secret snapshot without exchanging a token", async () => {
    const expiresAt = Date.now() + 3_600_000;
    const harness = makeDesktopApiHarness({
      keychainEntries: makeCachedKeychainEntries({
        userId: USER_A_ID,
        expiresAt,
      }),
      authFetch: async () => {
        return makeJsonResponse();
      },
    });
    expect(
      await callIpc(BackgroundJobContracts.session, { kind: "inspect" }),
    ).toEqual({ kind: "signedOut" });

    await callIpc(AuthContracts.getSession, {});
    const callsBefore = harness.authFetch.mock.calls.length;
    expect(
      await callIpc(BackgroundJobContracts.session, { kind: "inspect" }),
    ).toEqual({
      kind: "session",
      owner: { userId: USER_A_ID, generation: 0 },
      mode: "offline-cached",
      expiresAt,
    });
    expect(harness.authFetch).toHaveBeenCalledTimes(callsBefore);
  });

  it("recover refreshes only the matching owner and echoes the resulting owner", async () => {
    const expiresAt = Date.now() + 3_600_000;
    let online = false;
    const harness = makeDesktopApiHarness({
      keychainEntries: makeCachedKeychainEntries({
        userId: USER_A_ID,
        expiresAt,
      }),
      authFetch: async () => {
        return online
          ? makeJsonResponse(
              makeOkTokenResponse({
                userId: USER_A_ID,
                accessToken: "recovered-a",
              }).body,
            )
          : makeJsonResponse();
      },
    });
    await callIpc(AuthContracts.getSession, {});
    online = true;
    const callsBefore = harness.authFetch.mock.calls.length;

    expect(
      await callIpc(BackgroundJobContracts.session, {
        kind: "recover",
        owner: { userId: USER_B_ID, generation: 0 },
      }),
    ).toMatchObject({
      kind: "session",
      owner: { userId: USER_A_ID, generation: 0 },
      mode: "offline-cached",
    });
    expect(harness.authFetch).toHaveBeenCalledTimes(callsBefore);

    expect(
      await callIpc(BackgroundJobContracts.session, {
        kind: "recover",
        owner: { userId: USER_A_ID, generation: 0 },
      }),
    ).toMatchObject({
      kind: "session",
      owner: { userId: USER_A_ID, generation: 0 },
      mode: "online",
    });
    expect(harness.authFetch).toHaveBeenCalledTimes(callsBefore + 1);
  });

  it("rejects a session request with extra keys without echoing them", async () => {
    makeDesktopApiHarness({
      keychainEntries: makeCachedKeychainEntries({
        userId: USER_A_ID,
        expiresAt: Date.now() + 3_600_000,
      }),
    });
    await callIpc(AuthContracts.getSession, {});
    const badSession = {
      kind: "inspect" as const,
      extra: PRIVATE_SENTINEL,
    } as BackgroundJobSessionRequest;
    const badReply = await callIpc(BackgroundJobContracts.session, badSession);
    expect(badReply).toEqual({ kind: "unavailable" });
    expect(JSON.stringify(badReply)).not.toContain(PRIVATE_SENTINEL);
  });

  it("maps cancel refusal and unreadable bodies without leaking sentinels", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    try {
      const harness = makeDesktopApiHarness({
        apiFetch: async (rawUrl) => {
          return String(rawUrl).includes("/functions/v1/jobs/wake")
            ? makeThrowingBodyResponse({ status: 503, cancelMode: "syncThrow" })
            : new Response(
                JSON.stringify({
                  code: "42501",
                  hint: "cancel_not_allowed",
                  message: PRIVATE_SENTINEL,
                }),
                { status: 403 },
              );
        },
      });
      await harness.signInUser(USER_A_ID);
      const owner = expectSessionOwner(harness.jobAuth.snapshot());

      const cancelReply = await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "cancel", jobId: JOB_1_ID },
      });
      const wakeReply = await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "wake" },
      });

      expect(cancelReply).toEqual({
        kind: "failure",
        reason: "cancel_not_allowed",
        status: 403,
        data: null,
      });
      expect(wakeReply).toEqual({
        kind: "failure",
        reason: "http",
        status: 503,
        data: null,
      });
      const logs = spies
        .flatMap((spy) => {
          return spy.mock.calls.map((call) => {
            return format(...call);
          });
        })
        .join("\n");
      expect(JSON.stringify([cancelReply, wakeReply]) + logs).not.toContain(
        PRIVATE_SENTINEL,
      );
    } finally {
      spies.forEach((spy) => {
        spy.mockRestore();
      });
    }
  });

  it("catches handler throws before IPC serialization and rejects forged replies", async () => {
    const harness = makeDesktopApiHarness();
    vi.spyOn(harness.jobAuth, "snapshot").mockImplementation(() => {
      throw new Error(PRIVATE_SENTINEL);
    });
    const thrownExec = await callIpc(BackgroundJobContracts.execute, {
      owner: { userId: USER_A_ID, generation: 0 },
      op: { kind: "wake" },
    });
    const thrownSession = await callIpc(BackgroundJobContracts.session, {
      kind: "inspect",
    });
    expect(thrownExec).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });
    expect(thrownSession).toEqual({ kind: "unavailable" });

    const recoverHarness = makeDesktopApiHarness();
    await recoverHarness.signInUser(USER_A_ID);
    const recoverOwner = expectSessionOwner(recoverHarness.jobAuth.snapshot());
    vi.spyOn(recoverHarness.jobAuth, "refresh").mockRejectedValueOnce(
      new Error(`refresh:${PRIVATE_SENTINEL}`),
    );
    const thrownRecover = await callIpc(BackgroundJobContracts.session, {
      kind: "recover",
      owner: recoverOwner,
    });
    expect(thrownRecover).toEqual({ kind: "unavailable" });

    recoverHarness.replyRaw(BackgroundJobContracts.execute.name, {
      kind: "accepted",
      status: 200,
      data: PRIVATE_SENTINEL,
    });
    recoverHarness.replyRaw(BackgroundJobContracts.session.name, {
      kind: "session",
      owner: { userId: USER_A_ID, generation: 0 },
      mode: "online",
      expiresAt: Date.now() + 60_000,
      accessToken: PRIVATE_SENTINEL,
    });

    const forgedExec = await callIpc(BackgroundJobContracts.execute, {
      owner: { userId: USER_A_ID, generation: 0 },
      op: { kind: "wake" },
    });
    const forgedSession = await callIpc(BackgroundJobContracts.session, {
      kind: "inspect",
    });
    expect(forgedExec).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });
    expect(forgedSession).toEqual({ kind: "unavailable" });
    expect(
      JSON.stringify([
        thrownExec,
        thrownSession,
        thrownRecover,
        forgedExec,
        forgedSession,
      ]),
    ).not.toContain(PRIVATE_SENTINEL);
  });

  it("catches throws during 401 refresh and suspend before IPC serialization", async () => {
    const refreshHarness = makeDesktopApiHarness({
      apiFetch: async () => {
        return new Response(null, { status: 401 });
      },
    });
    await refreshHarness.signInUser(USER_A_ID);
    const refreshOwner = expectSessionOwner(refreshHarness.jobAuth.snapshot());
    vi.spyOn(refreshHarness.jobAuth, "refresh").mockRejectedValueOnce(
      new Error(`refresh:${PRIVATE_SENTINEL}`),
    );
    const refreshReply = await callIpc(BackgroundJobContracts.execute, {
      owner: refreshOwner,
      op: { kind: "wake" },
    });
    expect(refreshReply).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });

    const suspendHarness = makeDesktopApiHarness({
      apiFetch: async () => {
        return new Response(null, { status: 401 });
      },
    });
    await suspendHarness.signInUser(USER_A_ID);
    const suspendOwner = expectSessionOwner(suspendHarness.jobAuth.snapshot());
    vi.spyOn(suspendHarness.jobAuth, "suspend").mockImplementationOnce(() => {
      throw new Error(`suspend:${PRIVATE_SENTINEL}`);
    });
    const suspendReply = await callIpc(BackgroundJobContracts.execute, {
      owner: suspendOwner,
      op: { kind: "wake" },
    });
    expect(suspendReply).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });
    expect(JSON.stringify([refreshReply, suspendReply])).not.toContain(
      PRIVATE_SENTINEL,
    );
  });

  it("never logs sentinels when hooks throw during session recover or 401 execute refresh", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    try {
      let apiCalls = 0;
      let online = false;
      const harness = makeDesktopApiHarness({
        keychainEntries: makeCachedKeychainEntries({
          userId: USER_A_ID,
          expiresAt: Date.now() + 3_600_000,
        }),
        onAuthenticated: () => {
          throw new Error(`hook:${PRIVATE_SENTINEL}`);
        },
        authFetch: async () => {
          return online
            ? makeJsonResponse(
                makeOkTokenResponse({
                  userId: USER_A_ID,
                  accessToken: `fresh-${apiCalls}`,
                }).body,
              )
            : makeJsonResponse();
        },
        apiFetch: async () => {
          apiCalls += 1;
          return new Response(null, { status: apiCalls === 1 ? 401 : 204 });
        },
      });
      await callIpc(AuthContracts.getSession, {});
      online = true;
      const owner = expectSessionOwner(harness.jobAuth.snapshot());
      const recoverReply = await callIpc(BackgroundJobContracts.session, {
        kind: "recover",
        owner,
      });
      const execReply = await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "wake" },
      });
      expect(recoverReply).toMatchObject({ kind: "session", mode: "online" });
      expect(execReply).toEqual({ kind: "accepted", status: 204, data: null });
      const logs = spies
        .flatMap((spy) => {
          return spy.mock.calls.map((call) => {
            return format(...call);
          });
        })
        .join("\n");
      expect(JSON.stringify([recoverReply, execReply]) + logs).not.toContain(
        PRIVATE_SENTINEL,
      );
    } finally {
      spies.forEach((spy) => {
        spy.mockRestore();
      });
    }
  });
});
