/*
 * Unit tests for JobHttp untrusted input rejection, byId metadata reads,
 * error_code allowlist normalization, and result summary sanitization.
 */

import { describe, expect, it, vi } from "vitest";
import {
  EXPECTED_SELECT_COLUMNS,
  JOB_1_ID,
  JOB_2_ID,
  makeHostileResponse,
  makeJobDbRow,
  makeSendOptions,
  PRIVATE_SENTINEL,
} from "$/ServerApiClient/jobs/JobHttp/__tests__/JobHttp.fixtures.ts";
import { JobHttp } from "$/ServerApiClient/jobs/JobHttp/JobHttp.ts";
import type { JobOp } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";

describe("JobHttp byId reads and sanitization", () => {
  it("rejects untrusted op overrides without calling fetch", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const forgedOp = {
      kind: "byId" as const,
      jobId: JOB_1_ID,
      select: "*",
      bearer: PRIVATE_SENTINEL,
    } as JobOp;

    const reply = await JobHttp.send(
      makeSendOptions({ op: forgedOp, fetchImpl }),
    );

    expect(reply).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    { label: "non-UUID userId", patch: { userId: "not-a-uuid" } },
    { label: "blank token", patch: { accessToken: "   " } },
    { label: "blank anon key", patch: { supabaseAnonKey: "" } },
    {
      label: "credentialed supabaseUrl",
      patch: { supabaseUrl: "https://user:pass@api.example.test" },
    },
    {
      label: "non-http supabaseUrl",
      patch: { supabaseUrl: "file:///etc/passwd" },
    },
    {
      label: "supabaseUrl with query string",
      patch: { supabaseUrl: "https://api.example.test?select=*" },
    },
    {
      label: "supabaseUrl with hash fragment",
      patch: { supabaseUrl: "https://api.example.test#fragment" },
    },
    {
      label: "supabaseUrl with empty trailing query",
      patch: { supabaseUrl: "https://api.example.test?" },
    },
    {
      label: "supabaseUrl with empty trailing hash",
      patch: { supabaseUrl: "https://api.example.test#" },
    },
  ])("rejects $label without calling fetch", async ({ patch }) => {
    const fetchImpl = vi.fn<typeof fetch>();
    const reply = await JobHttp.send(makeSendOptions({ ...patch, fetchImpl }));
    expect(reply).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 0,
      data: null,
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("sends a metadata-only byId GET without created_by or cookies", async () => {
    const row = makeJobDbRow();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json([
        {
          ...row,
          payload: { addresses: [PRIVATE_SENTINEL] },
          claim_id: PRIVATE_SENTINEL,
        },
      ]),
    );

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "byId", jobId: JOB_1_ID }, fetchImpl }),
    );

    expect(reply).toEqual({ kind: "rows", rows: [row] });
    expect(JSON.stringify(reply)).not.toContain(PRIVATE_SENTINEL);
    const [rawUrl, init] = fetchImpl.mock.calls[0]!;
    const url = new URL(String(rawUrl));
    expect(url.pathname).toBe("/rest/v1/background_jobs");
    expect(url.searchParams.get("select")).toBe(EXPECTED_SELECT_COLUMNS);
    expect(url.searchParams.get("id")).toBe(`eq.${JOB_1_ID}`);
    expect(url.searchParams.has("created_by")).toBe(false);
    expect(init?.method).toBe("GET");
    expect(init?.credentials).toBe("omit");
    expect(init?.redirect).toBe("manual");
    expect(init?.cache).toBe("no-store");
    const headers = new Headers(init?.headers);
    expect(headers.get("Authorization")).toBe("Bearer bearer-token-a");
    expect(headers.get("apikey")).toBe("anon-public-key");
    expect(headers.get("Accept")).toBe("application/json");
  });

  it("returns empty rows when byId receives zero rows", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json([]));
    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "byId", jobId: JOB_1_ID }, fetchImpl }),
    );
    expect(reply).toEqual({ kind: "rows", rows: [] });
  });

  it("preserves HTTP error status on byId and cancels unused error body", async () => {
    const cancelSpy = vi.fn();
    const readSpy = vi.fn();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      makeHostileResponse({
        status: 503,
        cancelMode: "reject",
        onCancel: cancelSpy,
        onRead: readSpy,
      }),
    );

    const reply = await JobHttp.send(makeSendOptions({ fetchImpl }));
    expect(reply).toEqual({
      kind: "failure",
      reason: "http",
      status: 503,
      data: null,
    });
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(readSpy).not.toHaveBeenCalled();
  });

  it.each([
    { label: "multiple rows", body: [makeJobDbRow(), makeJobDbRow()] },
    { label: "wrong job id", body: [makeJobDbRow({ id: JOB_2_ID })] },
    { label: "object instead of array", body: makeJobDbRow() },
    {
      label: "schema-invalid status",
      body: [{ ...makeJobDbRow(), status: "paused" }],
    },
  ])("rejects byId response with $label as invalid", async ({ body }) => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(body));
    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "byId", jobId: JOB_1_ID }, fetchImpl }),
    );
    expect(reply).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 200,
      data: null,
    });
  });

  it("restricts error_code to known codes or the unknown sentinel", async () => {
    const knownRow = makeJobDbRow({
      status: "failed",
      finished_at: "2026-12-20T10:05:00.000000+00:00",
      error_code: "daily_capacity_reached",
    });
    const unknownRow = makeJobDbRow({
      status: "failed",
      finished_at: "2026-12-20T10:05:00.000000+00:00",
      error_code: PRIVATE_SENTINEL,
    });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([knownRow]))
      .mockResolvedValueOnce(Response.json([unknownRow]));

    expect(await JobHttp.send(makeSendOptions({ fetchImpl }))).toEqual({
      kind: "rows",
      rows: [knownRow],
    });
    const unknownReply = await JobHttp.send(makeSendOptions({ fetchImpl }));
    expect(unknownReply).toEqual({
      kind: "rows",
      rows: [{ ...unknownRow, error_code: "unknown" }],
    });
    expect(JSON.stringify(unknownReply)).not.toContain(PRIVATE_SENTINEL);
  });

  it("preserves allowlisted result summaries", async () => {
    const summary = {
      foundCount: 4,
      notFoundCount: 1,
      lookupCount: 5,
      remainingCount: 2,
      stoppedReason: "allowance_reached",
    };
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json([makeJobDbRow({ result: summary })]));

    expect(await JobHttp.send(makeSendOptions({ fetchImpl }))).toEqual({
      kind: "rows",
      rows: [makeJobDbRow({ result: summary })],
    });
  });

  it.each([
    {
      label: "non-numeric count",
      result: { foundCount: 4, notFoundCount: "x" },
    },
    { label: "negative count", result: { foundCount: -1, notFoundCount: 2 } },
    { label: "fractional count", result: { foundCount: 1.5 } },
    {
      label: "unknown stoppedReason",
      result: { foundCount: 4, stoppedReason: "x" },
    },
    { label: "extra key", result: { foundCount: 4, secret: PRIVATE_SENTINEL } },
    { label: "array payload", result: ["bad"] },
    { label: "string payload", result: PRIVATE_SENTINEL },
  ])(
    "rejects malformed result summary ($label) to null without partial counts",
    async ({ result }) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json([makeJobDbRow({ result })]));
      const reply = await JobHttp.send(makeSendOptions({ fetchImpl }));
      expect(reply).toEqual({
        kind: "rows",
        rows: [makeJobDbRow({ result: null })],
      });
      expect(JSON.stringify(reply)).not.toContain(PRIVATE_SENTINEL);
    },
  );
});
