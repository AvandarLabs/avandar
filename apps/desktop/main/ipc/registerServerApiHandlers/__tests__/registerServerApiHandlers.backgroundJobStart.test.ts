/*
 * Unit tests for backgroundJobs.execute starting a run: one send, refusals,
 * token refresh, the send deadline, and input limits.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests, callIpc } from "$/platform/ipc/client";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts";
import { createStartGeocodeDatasetOpForTest } from "$/test-utils/createStartGeocodeDatasetOpForTest";
import {
  expectSessionOwner,
  makeDeferredGate,
  makeJsonResponse,
  makeOkTokenResponse,
} from "../../registerAuthHandlers/__tests__/registerAuthHandlers.fixtures";
import {
  JOB_1_ID,
  makeDesktopApiHarness,
  PRIVATE_SENTINEL,
  USER_A_ID,
} from "./registerServerApiHandlers.fixtures";
import type {
  JobOp,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";

type SendDeadlineCase = {
  label: string;
  op: JobOp;
  heldMs: number;
  reply: JobReply;
  sendCount: number;
};

describe("registerServerApiHandlers background job start", () => {
  afterEach(() => {
    __setIpcBridgeForTests(undefined);
  });

  const makeStartHarness = async (
    options: Readonly<{
      apiFetch: typeof fetch;
      onRefresh?: () => Promise<void>;
      now?: () => number;
    }>,
  ) => {
    let tokenCount = 0;
    const harness = makeDesktopApiHarness({
      apiFetch: options.apiFetch,
      now: options.now,
      authFetch: async (url) => {
        if (url.includes("grant_type=refresh_token")) {
          await options.onRefresh?.();
        }
        tokenCount += 1;
        return makeJsonResponse(
          makeOkTokenResponse({
            userId: USER_A_ID,
            accessToken: `tok-${tokenCount}`,
          }).body,
        );
      },
    });
    await harness.signInUser(USER_A_ID);
    return {
      harness,
      owner: expectSessionOwner(harness.jobAuth.snapshot()),
    };
  };

  it("starts a run with one request to the start RPC", async () => {
    const op = createStartGeocodeDatasetOpForTest();
    const { harness, owner } = await makeStartHarness({
      apiFetch: async () => {
        return Response.json(JOB_1_ID);
      },
    });

    expect(
      await callIpc(BackgroundJobContracts.execute, { owner, op }),
    ).toEqual({ kind: "started", jobId: JOB_1_ID });
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
    const [url, init] = harness.apiFetch.mock.calls[0]!;
    expect(String(url)).toBe(
      "https://api.example.test/rest/v1/rpc/rpc_background_jobs__start_geocode_dataset",
    );
    expect(JSON.parse(String(init?.body))).toStrictEqual({
      p_dataset_id: op.datasetId,
      p_chains: op.chains,
      p_expected_binding: op.expectedBinding,
    });
  });

  it("returns only the refusal and remaining lookups over IPC", async () => {
    const { owner } = await makeStartHarness({
      apiFetch: async () => {
        return Response.json(
          {
            hint: "allowance_exceeded",
            details: '{"remaining": 3}',
            message: PRIVATE_SENTINEL,
          },
          { status: 400 },
        );
      },
    });

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: createStartGeocodeDatasetOpForTest(),
      }),
    ).toEqual({
      kind: "startRefused",
      hint: "allowance_exceeded",
      remaining: 3,
    });
  });

  it("refreshes a rejected token without sending the start again", async () => {
    const { harness, owner } = await makeStartHarness({
      apiFetch: async (_url, init) => {
        return new Headers(init?.headers).get("Authorization") ===
          "Bearer tok-1"
          ? new Response(null, { status: 401 })
          : Response.json(JOB_1_ID);
      },
    });
    const op = createStartGeocodeDatasetOpForTest();

    expect(
      await callIpc(BackgroundJobContracts.execute, { owner, op }),
    ).toEqual({
      kind: "failure",
      reason: "session_refreshed",
      status: 401,
      data: null,
    });
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
    expect(harness.authState.accessToken?.token).toBe("tok-2");

    expect(
      await callIpc(BackgroundJobContracts.execute, { owner, op }),
    ).toEqual({ kind: "started", jobId: JOB_1_ID });
    expect(harness.apiFetch).toHaveBeenCalledTimes(2);
  });

  it("refreshes a token near expiry before the only send", async () => {
    const { harness, owner } = await makeStartHarness({
      apiFetch: async () => {
        return Response.json(JOB_1_ID);
      },
    });
    harness.authState.accessToken = {
      token: "expiring",
      expiresAt: Date.now() + 1_000,
    };

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: createStartGeocodeDatasetOpForTest(),
      }),
    ).toEqual({ kind: "started", jobId: JOB_1_ID });
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
    expect(
      new Headers(harness.apiFetch.mock.calls[0]![1]?.headers).get(
        "Authorization",
      ),
    ).toBe("Bearer tok-2");
  });

  it("reports a rejected session when the token refresh after a 401 fails", async () => {
    const { harness, owner } = await makeStartHarness({
      apiFetch: async () => {
        return new Response(null, { status: 401 });
      },
      onRefresh: async () => {
        throw new TypeError(PRIVATE_SENTINEL);
      },
    });

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: createStartGeocodeDatasetOpForTest(),
      }),
    ).toEqual({ kind: "failure", reason: "session", status: 401, data: null });
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      label: "sends nothing for a start",
      op: createStartGeocodeDatasetOpForTest(),
      heldMs: 25_000,
      reply: { kind: "failure", reason: "network", status: 0, data: null },
      sendCount: 0,
    },
    {
      label: "still sends a start once",
      op: createStartGeocodeDatasetOpForTest(),
      heldMs: 24_999,
      reply: { kind: "started", jobId: JOB_1_ID },
      sendCount: 1,
    },
    {
      label: "still sends a cancel once",
      op: { kind: "cancel", jobId: JOB_1_ID },
      heldMs: 25_000,
      reply: { kind: "rpcAccepted", data: null },
      sendCount: 1,
    },
  ] satisfies readonly SendDeadlineCase[])(
    "$label when the refresh before the send took $heldMs ms",
    async ({ op, heldMs, reply, sendCount }) => {
      let clockMs = Date.now();
      const refresh = makeDeferredGate();
      const { harness, owner } = await makeStartHarness({
        apiFetch: async () => {
          return Response.json(JOB_1_ID);
        },
        onRefresh: async () => {
          refresh.start.resolve();
          await refresh.done.promise;
        },
        now: () => {
          return clockMs;
        },
      });
      harness.authState.accessToken = {
        token: "expiring",
        expiresAt: clockMs + 1_000,
      };

      const pending = callIpc(BackgroundJobContracts.execute, { owner, op });
      await refresh.start.promise;
      clockMs += heldMs;
      refresh.done.resolve();

      expect(await pending).toEqual(reply);
      expect(harness.apiFetch).toHaveBeenCalledTimes(sendCount);
    },
  );

  it("sends nothing when the owner signs out during the refresh before the send", async () => {
    const refresh = makeDeferredGate();
    const { harness, owner } = await makeStartHarness({
      apiFetch: vi.fn<typeof fetch>(),
      onRefresh: async () => {
        refresh.start.resolve();
        await refresh.done.promise;
      },
    });
    harness.authState.accessToken = {
      token: "expiring",
      expiresAt: Date.now() + 1_000,
    };

    const pending = callIpc(BackgroundJobContracts.execute, {
      owner,
      op: createStartGeocodeDatasetOpForTest(),
    });
    await refresh.start.promise;
    await callIpc(AuthContracts.signOut, {});
    refresh.done.resolve();

    expect(await pending).toMatchObject({ kind: "failure", reason: "stale" });
    expect(harness.apiFetch).not.toHaveBeenCalled();
  });

  it("sends a start only once when its reply is lost", async () => {
    const { harness, owner } = await makeStartHarness({
      apiFetch: async () => {
        throw new TypeError(PRIVATE_SENTINEL);
      },
    });

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: createStartGeocodeDatasetOpForTest(),
      }),
    ).toEqual({ kind: "failure", reason: "network", status: 0, data: null });
    expect(harness.apiFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects a start that breaks a limit before any request", async () => {
    const { harness, owner } = await makeStartHarness({
      apiFetch: vi.fn<typeof fetch>(),
    });
    const { chains } = createStartGeocodeDatasetOpForTest();

    expect(
      await callIpc(BackgroundJobContracts.execute, {
        owner,
        op: createStartGeocodeDatasetOpForTest({
          chains: [...chains, chains[0]!],
        }),
      }),
    ).toEqual({ kind: "failure", reason: "invalid", status: 0, data: null });
    expect(harness.apiFetch).not.toHaveBeenCalled();
  });
});
