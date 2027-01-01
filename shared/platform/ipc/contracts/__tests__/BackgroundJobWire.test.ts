import { describe, expect, it } from "vitest";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import { BackgroundJobWire } from "$/platform/ipc/contracts/BackgroundJobWire.ts";

const USER_UUID = "11111111-1111-4111-8111-111111111111";
const JOB_UUID = "22222222-2222-4222-8222-222222222222";
const WORKSPACE_UUID = "33333333-3333-4333-8333-333333333333";
const DATASET_UUID = "44444444-4444-4444-8444-444444444444";
const PRIVATE_SENTINEL = "private-contract-sentinel";

function _makeValidRow() {
  return {
    attempt_count: 1,
    created_at: "2026-12-20T10:00:00.000000+00:00",
    created_by: USER_UUID,
    dataset_id: DATASET_UUID,
    error_code: null,
    finished_at: null,
    heartbeat_at: null,
    id: JOB_UUID,
    job_type: "geocode_dataset" as const,
    progress_current: 2,
    progress_total: 10,
    result: null,
    started_at: "2026-12-20T10:00:01.000000+00:00",
    status: "running" as const,
    updated_at: "2026-12-20T10:00:02.000000+00:00",
    workspace_id: WORKSPACE_UUID,
  };
}

describe("BackgroundJobContracts wire validation", () => {
  it("accepts strict session requests and rejects malformed or extra-key envelopes", () => {
    expect(BackgroundJobWire.parseSessionRequest({ kind: "inspect" })).toEqual({
      kind: "inspect",
    });
    expect(
      BackgroundJobWire.parseSessionRequest({
        kind: "recover",
        owner: { userId: USER_UUID, generation: 0 },
      }),
    ).toEqual({
      kind: "recover",
      owner: { userId: USER_UUID, generation: 0 },
    });

    const invalidRequests: unknown[] = [
      null,
      { kind: "inspect", extra: true },
      { kind: "recover" },
      { kind: "recover", owner: { userId: "not-a-uuid", generation: 0 } },
      { kind: "recover", owner: { userId: USER_UUID, generation: -1 } },
      { kind: "recover", owner: { userId: USER_UUID, generation: 1.5 } },
      {
        kind: "recover",
        owner: { userId: USER_UUID, generation: Number.MAX_SAFE_INTEGER + 1 },
      },
      {
        kind: "recover",
        owner: { userId: USER_UUID, generation: 1, bearer: PRIVATE_SENTINEL },
      },
    ];
    invalidRequests.forEach((raw) => {
      expect(BackgroundJobWire.parseSessionRequest(raw)).toBeUndefined();
    });
  });

  it("accepts strict execute requests and rejects overrides or invalid ids", () => {
    const owner = { userId: USER_UUID, generation: 2 };
    expect(
      BackgroundJobWire.parseExecuteRequest({
        owner,
        op: { kind: "byId", jobId: JOB_UUID },
      }),
    ).toEqual({ owner, op: { kind: "byId", jobId: JOB_UUID } });
    expect(
      BackgroundJobWire.parseExecuteRequest({
        owner,
        op: { kind: "unfinished" },
      }),
    ).toEqual({ owner, op: { kind: "unfinished" } });
    expect(
      BackgroundJobWire.parseExecuteRequest({
        owner,
        op: { kind: "cancel", jobId: JOB_UUID },
      }),
    ).toEqual({ owner, op: { kind: "cancel", jobId: JOB_UUID } });
    expect(
      BackgroundJobWire.parseExecuteRequest({ owner, op: { kind: "wake" } }),
    ).toEqual({ owner, op: { kind: "wake" } });

    const invalidRequests: unknown[] = [
      null,
      { owner, op: { kind: "wake" }, select: "*", bearer: PRIVATE_SENTINEL },
      { owner, op: { kind: "byId", jobId: "bad-uuid" } },
      { owner, op: { kind: "cancel", jobId: JOB_UUID, route: "other" } },
      { owner, op: { kind: "unfinished", filter: "all" } },
      { owner: { userId: USER_UUID, generation: -1 }, op: { kind: "wake" } },
    ];
    invalidRequests.forEach((raw) => {
      expect(BackgroundJobWire.parseExecuteRequest(raw)).toBeUndefined();
    });
  });

  it("accepts unavailable and rejects forged DesktopSession replies to unavailable without leaking fields", () => {
    const valid = {
      kind: "session" as const,
      owner: { userId: USER_UUID, generation: 1 },
      mode: "online" as const,
      expiresAt: 1_700_000_000_000,
    };
    expect(BackgroundJobContracts.session.parseResponse(valid)).toEqual(valid);
    expect(
      BackgroundJobContracts.session.parseResponse({ kind: "signedOut" }),
    ).toEqual({ kind: "signedOut" });
    expect(
      BackgroundJobContracts.session.parseResponse({ kind: "transition" }),
    ).toEqual({ kind: "transition" });
    expect(
      BackgroundJobContracts.session.parseResponse({ kind: "unavailable" }),
    ).toEqual({ kind: "unavailable" });

    const forgedReplies: unknown[] = [
      null,
      { kind: "signedOut", extra: PRIVATE_SENTINEL },
      { kind: "unavailable", extra: PRIVATE_SENTINEL },
      { ...valid, accessToken: PRIVATE_SENTINEL },
      { ...valid, mode: "admin" },
      { ...valid, owner: { userId: "bad", generation: 1 } },
      { ...valid, owner: { userId: USER_UUID, generation: -1 } },
      { ...valid, expiresAt: Number.NaN },
    ];
    forgedReplies.forEach((raw) => {
      const parsed = BackgroundJobContracts.session.parseResponse(raw);
      expect(parsed).toEqual({ kind: "unavailable" });
      expect(JSON.stringify(parsed)).not.toContain(PRIVATE_SENTINEL);
    });
  });

  it("rejects forged JobReply success and status envelopes to invalid", () => {
    const validRow = _makeValidRow();
    expect(
      BackgroundJobContracts.execute.parseResponse({
        kind: "rows",
        rows: [validRow],
      }),
    ).toEqual({ kind: "rows", rows: [validRow] });
    expect(
      BackgroundJobContracts.execute.parseResponse({
        kind: "accepted",
        status: 204,
        data: null,
      }),
    ).toEqual({ kind: "accepted", status: 204, data: null });
    expect(
      BackgroundJobContracts.execute.parseResponse({
        kind: "rpcAccepted",
        data: null,
      }),
    ).toEqual({ kind: "rpcAccepted", data: null });

    const forgedReplies: unknown[] = [
      null,
      { kind: "accepted", status: 200, data: null },
      { kind: "accepted", status: 204, data: { leaked: PRIVATE_SENTINEL } },
      { kind: "rpcAccepted", data: "ok" },
      { kind: "failure", reason: "http", status: 200, data: null },
      {
        kind: "failure",
        reason: "cancel_not_allowed",
        status: 401,
        data: null,
      },
      {
        kind: "failure",
        reason: "cancel_not_allowed",
        status: 500,
        data: null,
      },
      { kind: "failure", reason: "network", status: 503, data: null },
      { kind: "failure", reason: "forged", status: 500, data: null },
      { kind: "rows", rows: [{ ...validRow, payload: PRIVATE_SENTINEL }] },
      { kind: "rows", rows: [{ ...validRow, error_code: PRIVATE_SENTINEL }] },
      {
        kind: "rows",
        rows: [
          { ...validRow, result: { foundCount: 1, bad: PRIVATE_SENTINEL } },
        ],
      },
    ];
    forgedReplies.forEach((raw) => {
      const parsed = BackgroundJobContracts.execute.parseResponse(raw);
      expect(parsed).toEqual({
        kind: "failure",
        reason: "invalid",
        status: 0,
        data: null,
      });
      expect(JSON.stringify(parsed)).not.toContain(PRIVATE_SENTINEL);
    });

    const normalizedZero = BackgroundJobContracts.execute.parseResponse({
      kind: "failure",
      reason: "network",
      status: -0,
      data: null,
    });
    expect(normalizedZero).toEqual({
      kind: "failure",
      reason: "network",
      status: 0,
      data: null,
    });
    if (normalizedZero.kind === "failure") {
      expect(Object.is(normalizedZero.status, 0)).toBe(true);
    }
  });
});
