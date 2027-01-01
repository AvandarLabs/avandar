/*
 * Unit tests for backgroundJobs.execute across every auth state (absent owner,
 * transition, offline cache, wrong user, wrong generation, expired token,
 * malformed op, and valid online session).
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests, callIpc } from "$/platform/ipc/client";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts";
import { createStartGeocodeDatasetOpForTest } from "$/test-utils/createStartGeocodeDatasetOpForTest";
import {
  expectSessionOwner,
  makeCachedKeychainEntries,
  makeDeferredGate,
  makeJsonResponse,
  makeOkTokenResponse,
} from "../../registerAuthHandlers/__tests__/registerAuthHandlers.fixtures";
import {
  JOB_1_ID,
  makeDesktopApiHarness,
  makeJobRow,
  PRIVATE_SENTINEL,
  USER_A_ID,
  USER_B_ID,
} from "./registerServerApiHandlers.fixtures";
import type {
  BackgroundJobExecuteRequest,
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";

const ALL_OPS: readonly JobOp[] = [
  { kind: "byId", jobId: JOB_1_ID },
  { kind: "unfinished" },
  { kind: "cancel", jobId: JOB_1_ID },
  { kind: "wake" },
  createStartGeocodeDatasetOpForTest(),
];

describe("registerServerApiHandlers background job execute admission", () => {
  afterEach(() => {
    __setIpcBridgeForTests(undefined);
  });

  it.each(ALL_OPS)(
    "blocks $kind when signed out, transitioning, offline-cached, wrong owner, or expired",
    async (op) => {
      const hook = makeDeferredGate();
      const harness = makeDesktopApiHarness({
        keychainEntries: makeCachedKeychainEntries({
          userId: USER_A_ID,
          expiresAt: Date.now() + 3_600_000,
        }),
        onOfflineSessionRestored: async () => {
          hook.start.resolve();
          await hook.done.promise;
        },
        authFetch: async (url) => {
          return url.includes("grant_type=password")
            ? makeJsonResponse(
                makeOkTokenResponse({ userId: USER_A_ID, accessToken: "a-tok" })
                  .body,
              )
            : makeJsonResponse();
        },
      });
      const ownerA0 = { userId: USER_A_ID, generation: 0 };

      expect(
        await callIpc(BackgroundJobContracts.execute, { owner: ownerA0, op }),
      ).toMatchObject({ kind: "failure", reason: "session", status: 0 });

      const restoring = callIpc(AuthContracts.getSession, {});
      await hook.start.promise;
      expect(
        await callIpc(BackgroundJobContracts.execute, { owner: ownerA0, op }),
      ).toMatchObject({ kind: "failure", reason: "session", status: 0 });
      hook.done.resolve();
      await restoring;

      const callsBeforeCached = harness.authFetch.mock.calls.length;
      expect(
        await callIpc(BackgroundJobContracts.execute, { owner: ownerA0, op }),
      ).toMatchObject({ kind: "failure", reason: "session", status: 0 });
      expect(harness.authFetch).toHaveBeenCalledTimes(callsBeforeCached);

      await harness.signInUser(USER_A_ID);
      const active = expectSessionOwner(harness.jobAuth.snapshot());
      expect(
        await callIpc(BackgroundJobContracts.execute, {
          owner: { userId: USER_B_ID, generation: active.generation },
          op,
        }),
      ).toMatchObject({ kind: "failure", reason: "stale", status: 0 });
      expect(
        await callIpc(BackgroundJobContracts.execute, {
          owner: { userId: USER_A_ID, generation: active.generation + 1 },
          op,
        }),
      ).toMatchObject({ kind: "failure", reason: "stale", status: 0 });

      const callsBeforeExpired = harness.authFetch.mock.calls.length;
      harness.authState.accessToken = {
        token: "expired-token",
        expiresAt: Date.now() - 1_000,
      };
      expect(
        await callIpc(BackgroundJobContracts.execute, { owner: active, op }),
      ).toMatchObject({ kind: "failure", reason: "session", status: 0 });
      expect(harness.authFetch).toHaveBeenCalledTimes(callsBeforeExpired);

      await callIpc(AuthContracts.signOut, {});
      expect(
        await callIpc(BackgroundJobContracts.execute, { owner: active, op }),
      ).toMatchObject({ kind: "failure", reason: "stale", status: 0 });
      expect(harness.apiFetch).not.toHaveBeenCalled();
    },
  );

  it("executes the read, cancel, and wake operations for an online session and rejects untrusted overrides", async () => {
    const row = makeJobRow();
    const harness = makeDesktopApiHarness({
      apiFetch: async (rawUrl) => {
        const url = String(rawUrl);
        if (url.includes("/functions/v1/jobs/wake") || url.includes("rpc_")) {
          return new Response(null, { status: 204 });
        }
        return Response.json(url.includes("or=") ? [] : [row]);
      },
    });
    await harness.signInUser(USER_A_ID);
    const owner = expectSessionOwner(harness.jobAuth.snapshot());

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "byId", jobId: JOB_1_ID },
      }),
    ).toEqual({ kind: "rows", rows: [row] });
    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "unfinished" },
      }),
    ).toEqual({ kind: "rows", rows: [row] });
    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "cancel", jobId: JOB_1_ID },
      }),
    ).toEqual({ kind: "rpcAccepted", data: null });
    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: { kind: "wake" },
      }),
    ).toEqual({ kind: "accepted", status: 204, data: null });

    const callsBeforeBad = harness.apiFetch.mock.calls.length;
    const untrusted = {
      owner,
      op: { kind: "byId" as const, jobId: JOB_1_ID },
      select: "*",
      bearer: PRIVATE_SENTINEL,
    } as BackgroundJobExecuteRequest;
    expect(await callIpc(BackgroundJobContracts.execute, untrusted)).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });
    expect(harness.apiFetch).toHaveBeenCalledTimes(callsBeforeBad);
  });
});
