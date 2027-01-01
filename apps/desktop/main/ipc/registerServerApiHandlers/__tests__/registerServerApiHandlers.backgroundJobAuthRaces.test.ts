/*
 * Unit tests for background job auth recovery, 401 refresh/retry/suspend,
 * concurrent 401 rotation reuse, and sign-out or A->B->A race fencing.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests, callIpc } from "$/platform/ipc/client";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts";
import {
  expectSessionOwner,
  getEmailFromAuthRequestBody,
  makeDeferred,
  makeDeferredGate,
  makeJsonResponse,
  makeOkTokenResponse,
} from "../../registerAuthHandlers/__tests__/registerAuthHandlers.fixtures";
import {
  JOB_1_ID,
  JOB_2_ID,
  makeDesktopApiHarness,
  makeJobRow,
  makeThrowingBodyResponse,
  USER_A_ID,
  USER_B_ID,
} from "./registerServerApiHandlers.fixtures";

describe("registerServerApiHandlers background job auth races", () => {
  afterEach(() => {
    __setIpcBridgeForTests(undefined);
  });

  it("joins guarded refresh before send when an online token is near expiry", async () => {
    let seq = 0;
    const harness = makeDesktopApiHarness({
      authFetch: async () => {
        seq += 1;
        return makeJsonResponse(
          makeOkTokenResponse({
            userId: USER_A_ID,
            accessToken: `tok-${seq}`,
            expiresIn: seq === 1 ? 30 : 3600,
          }).body,
        );
      },
      apiFetch: async () => {
        return new Response(null, { status: 204 });
      },
    });
    await harness.signInUser(USER_A_ID);
    const owner = expectSessionOwner(harness.jobAuth.snapshot());

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "wake" },
      }),
    ).toEqual({ kind: "accepted", status: 204, data: null });
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
    const header = new Headers(
      harness.apiFetch.mock.calls[0]?.[1]?.headers,
    ).get("Authorization");
    expect(header).toBe("Bearer tok-2");
  });

  it("refreshes once on unexpired 401, cancels the 401 body, and retries to 204", async () => {
    let seq = 0;
    const cancelSpy = vi.fn();
    const readSpy = vi.fn();
    const harness = makeDesktopApiHarness({
      authFetch: async () => {
        seq += 1;
        return makeJsonResponse(
          makeOkTokenResponse({ userId: USER_A_ID, accessToken: `tok-${seq}` })
            .body,
        );
      },
      apiFetch: async (_url, init) => {
        if (
          new Headers(init?.headers).get("Authorization") === "Bearer tok-1"
        ) {
          return makeThrowingBodyResponse({
            status: 401,
            cancelMode: "reject",
            onCancel: cancelSpy,
            onRead: readSpy,
          });
        }
        return new Response(null, { status: 204 });
      },
    });
    await harness.signInUser(USER_A_ID);
    const owner = expectSessionOwner(harness.jobAuth.snapshot());

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "wake" },
      }),
    ).toEqual({ kind: "accepted", status: 204, data: null });
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(readSpy).not.toHaveBeenCalled();
    expect(harness.apiFetch).toHaveBeenCalledTimes(2);
    expect(harness.jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
  });

  it("suspends the rejected token on repeat 401 and returns session failure", async () => {
    let seq = 0;
    const harness = makeDesktopApiHarness({
      authFetch: async () => {
        seq += 1;
        return makeJsonResponse(
          makeOkTokenResponse({ userId: USER_A_ID, accessToken: `tok-${seq}` })
            .body,
        );
      },
      apiFetch: async () => {
        return new Response(null, { status: 401 });
      },
    });
    await harness.signInUser(USER_A_ID);
    const owner = expectSessionOwner(harness.jobAuth.snapshot());

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "wake" },
      }),
    ).toEqual({ kind: "failure", reason: "session", status: 401, data: null });
    expect(harness.apiFetch).toHaveBeenCalledTimes(2);
    expect(harness.jobAuth.snapshot()).toMatchObject({
      owner,
      mode: "offline-cached",
    });
  });

  it("coalesces concurrent 401s and reuses a rotated token without a second refresh", async () => {
    let seq = 0;
    let refreshCount = 0;
    let initial401Count = 0;
    const secondInitial401 = makeDeferred();
    const harness = makeDesktopApiHarness({
      authFetch: async (url) => {
        seq += 1;
        if (url.includes("grant_type=refresh_token")) {
          refreshCount += 1;
        }
        return makeJsonResponse(
          makeOkTokenResponse({ userId: USER_A_ID, accessToken: `tok-${seq}` })
            .body,
        );
      },
      apiFetch: async (_url, init) => {
        if (
          new Headers(init?.headers).get("Authorization") === "Bearer tok-1"
        ) {
          initial401Count += 1;
          if (initial401Count === 2) {
            await secondInitial401.promise;
          }
          return new Response(null, { status: 401 });
        }
        secondInitial401.resolve();
        return new Response(null, { status: 204 });
      },
    });
    await harness.signInUser(USER_A_ID);
    const owner = expectSessionOwner(harness.jobAuth.snapshot());

    const results = await Promise.all([
      callIpc(BackgroundJobContracts.execute, { owner, op: { kind: "wake" } }),
      callIpc(BackgroundJobContracts.execute, { owner, op: { kind: "wake" } }),
    ]);

    expect(results).toEqual([
      { kind: "accepted", status: 204, data: null },
      { kind: "accepted", status: 204, data: null },
    ]);
    expect(refreshCount).toBe(1);
    expect(harness.apiFetch).toHaveBeenCalledTimes(4);
  });

  it("never rebinds user A to user B when account switches during 401 refresh", async () => {
    const refreshGate = makeDeferredGate();
    const sentTokens: string[] = [];
    const harness = makeDesktopApiHarness({
      authFetch: async (url, init) => {
        if (url.includes("grant_type=refresh_token")) {
          refreshGate.start.resolve();
          await refreshGate.done.promise;
          return makeJsonResponse(
            makeOkTokenResponse({ userId: USER_A_ID, accessToken: "a-fresh" })
              .body,
          );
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
      apiFetch: async (_url, init) => {
        sentTokens.push(new Headers(init?.headers).get("Authorization") ?? "");
        return new Response(null, { status: 401 });
      },
    });
    await harness.signInUser(USER_A_ID);
    const ownerA = expectSessionOwner(harness.jobAuth.snapshot());

    const delayedResult = callIpc(BackgroundJobContracts.execute, {
      owner: ownerA,
      op: { kind: "wake" },
    });
    await refreshGate.start.promise;
    await harness.signInUser(USER_B_ID);
    refreshGate.done.resolve();

    expect(await delayedResult).toEqual({
      kind: "failure",
      reason: "stale",
      status: 0,
      data: null,
    });
    expect(
      sentTokens.filter((token) => {
        return token.includes(USER_B_ID);
      }),
    ).toHaveLength(0);
    expect(harness.jobAuth.snapshot()).toMatchObject({
      owner: { userId: USER_B_ID },
      mode: "online",
    });
  });

  it.each(["signOut", "aba"] as const)(
    "returns stale on %s during a deferred unfinished page, parse, or cancel",
    async (transition) => {
      const pageGate = makeDeferredGate();
      const parseGate = makeDeferredGate();
      const cancelGate = makeDeferredGate();
      const seenHeaders: string[] = [];
      let signInSeq = 0;
      const harness = makeDesktopApiHarness({
        authFetch: async (_url, init) => {
          signInSeq += 1;
          const userId = getEmailFromAuthRequestBody(init.body).startsWith(
            USER_B_ID,
          )
            ? USER_B_ID
            : USER_A_ID;
          return makeJsonResponse(
            makeOkTokenResponse({
              userId,
              accessToken: `tok-${userId}-${signInSeq}`,
            }).body,
          );
        },
        apiFetch: async (rawUrl, init) => {
          seenHeaders.push(
            new Headers(init?.headers).get("Authorization") ?? "",
          );
          const url = String(rawUrl);
          if (url.includes("rpc_background_jobs__cancel")) {
            cancelGate.start.resolve();
            await cancelGate.done.promise;
            return new Response(null, { status: 204 });
          }
          if (url.includes("id=eq.")) {
            const response = Response.json([makeJobRow()]);
            const originalJson = response.json.bind(response);
            Object.defineProperty(response, "json", {
              value: async () => {
                parseGate.start.resolve();
                await parseGate.done.promise;
                return originalJson();
              },
            });
            return response;
          }
          pageGate.start.resolve();
          await pageGate.done.promise;
          return Response.json([makeJobRow({ id: JOB_2_ID })]);
        },
      });
      await harness.signInUser(USER_A_ID);
      const ownerA1 = expectSessionOwner(harness.jobAuth.snapshot());

      const pending = [
        callIpc(BackgroundJobContracts.execute, {
          owner: ownerA1,
          op: { kind: "unfinished" },
        }),
        callIpc(BackgroundJobContracts.execute, {
          owner: ownerA1,
          op: { kind: "byId", jobId: JOB_1_ID },
        }),
        callIpc(BackgroundJobContracts.execute, {
          owner: ownerA1,
          op: { kind: "cancel", jobId: JOB_1_ID },
        }),
      ];
      await Promise.all([
        pageGate.start.promise,
        parseGate.start.promise,
        cancelGate.start.promise,
      ]);

      if (transition === "signOut") {
        await callIpc(AuthContracts.signOut, {});
      } else {
        await harness.signInUser(USER_B_ID);
        await harness.signInUser(USER_A_ID);
      }

      pageGate.done.resolve();
      parseGate.done.resolve();
      cancelGate.done.resolve();

      const stale = { kind: "failure", reason: "stale", status: 0, data: null };
      expect(await Promise.all(pending)).toEqual([stale, stale, stale]);
      expect(seenHeaders).toEqual([
        `Bearer tok-${USER_A_ID}-1`,
        `Bearer tok-${USER_A_ID}-1`,
        `Bearer tok-${USER_A_ID}-1`,
      ]);
    },
  );
});
