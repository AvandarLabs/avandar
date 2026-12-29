/*
 * Unit tests for JobHttp mutation operations (cancel RPC and wake function),
 * unused body cancellation, status preservation, timeouts, and abort signals.
 */

import { describe, expect, it, vi } from "vitest";
import {
  JOB_1_ID,
  makeHostileResponse,
  makeSendOptions,
  PRIVATE_SENTINEL,
} from "$/ServerApiClient/jobs/JobHttp/__tests__/JobHttp.fixtures.ts";
import { JobHttp } from "$/ServerApiClient/jobs/JobHttp/JobHttp.ts";

describe("JobHttp cancel and wake mutations", () => {
  it("posts fixed JSON to rpc_background_jobs__cancel and returns rpcAccepted on 2xx", async () => {
    const cancelSpy = vi.fn();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      makeHostileResponse({ status: 204, onCancel: cancelSpy }),
    );

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "cancel", jobId: JOB_1_ID }, fetchImpl }),
    );

    expect(reply).toEqual({ kind: "rpcAccepted", data: null });
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = fetchImpl.mock.calls[0]!;
    expect(String(rawUrl)).toBe(
      "https://api.example.test/rest/v1/rpc/rpc_background_jobs__cancel",
    );
    expect(init?.method).toBe("POST");
    expect(init?.credentials).toBe("omit");
    expect(init?.redirect).toBe("manual");
    expect(init?.cache).toBe("no-store");
    expect(JSON.parse(String(init?.body))).toEqual({ p_job_id: JOB_1_ID });
  });

  it("maps only a safe parsed cancel_not_allowed RPC hint without leaking details", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: "42501",
          hint: "cancel_not_allowed",
          message: PRIVATE_SENTINEL,
          details: PRIVATE_SENTINEL,
        }),
        { status: 403 },
      ),
    );

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "cancel", jobId: JOB_1_ID }, fetchImpl }),
    );

    expect(reply).toEqual({
      kind: "failure",
      reason: "cancel_not_allowed",
      status: 403,
      data: null,
    });
    expect(JSON.stringify(reply)).not.toContain(PRIVATE_SENTINEL);
  });

  it.each([
    {
      label: "status 403 alone",
      response: () => {
        return new Response("", { status: 403 });
      },
    },
    {
      label: "message text mentioning cancel_not_allowed",
      response: () => {
        return new Response(
          JSON.stringify({ message: "cancel_not_allowed" }),
          { status: 403 },
        );
      },
    },
    {
      label: "HTML body mentioning cancel_not_allowed",
      response: () => {
        return new Response("<html>cancel_not_allowed</html>", { status: 403 });
      },
    },
    {
      label: "JSON string literal",
      response: () => {
        return new Response(JSON.stringify("cancel_not_allowed"), {
          status: 403,
        });
      },
    },
    {
      label: "unreadable throwing error body",
      response: () => {
        return makeHostileResponse({ status: 403, cancelMode: "reject" });
      },
    },
  ])(
    "does not infer cancel_not_allowed from $label",
    async ({ response }) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(response());

      const reply = await JobHttp.send(
        makeSendOptions({
          op: { kind: "cancel", jobId: JOB_1_ID },
          fetchImpl,
        }),
      );

      expect(reply).toEqual({
        kind: "failure",
        reason: "http",
        status: 403,
        data: null,
      });
      expect(JSON.stringify(reply)).not.toContain(PRIVATE_SENTINEL);
    },
  );

  it("cancels a 401 cancel body without reading it", async () => {
    const readSpy = vi.fn();
    const cancelSpy = vi.fn();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      makeHostileResponse({
        status: 401,
        cancelMode: "reject",
        onCancel: cancelSpy,
        onRead: readSpy,
      }),
    );

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "cancel", jobId: JOB_1_ID }, fetchImpl }),
    );

    expect(reply).toEqual({
      kind: "failure",
      reason: "http",
      status: 401,
      data: null,
    });
    expect(readSpy).not.toHaveBeenCalled();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
  });

  it("posts wake with no body and accepts only 204 without reading response body", async () => {
    const readSpy = vi.fn();
    const cancelSpy = vi.fn();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      makeHostileResponse({
        status: 204,
        cancelMode: "syncThrow",
        onCancel: cancelSpy,
        onRead: readSpy,
      }),
    );

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "wake" }, fetchImpl }),
    );

    expect(reply).toEqual({ kind: "accepted", status: 204, data: null });
    expect(readSpy).not.toHaveBeenCalled();
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = fetchImpl.mock.calls[0]!;
    expect(String(rawUrl)).toBe("https://api.example.test/functions/v1/jobs/wake");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    expect(init?.credentials).toBe("omit");
    expect(init?.redirect).toBe("manual");
    expect(init?.cache).toBe("no-store");
    expect(new Headers(init?.headers).has("Content-Type")).toBe(false);
  });

  it.each([
    { status: 401, mode: "reject" as const, expectedReason: "http" },
    { status: 502, mode: "syncThrow" as const, expectedReason: "http" },
    { status: 503, mode: "bodyGetterThrow" as const, expectedReason: "http" },
    { status: 200, mode: "resolve" as const, expectedReason: "invalid" },
    { status: 202, mode: "resolve" as const, expectedReason: "invalid" },
    { status: 302, mode: "resolve" as const, expectedReason: "invalid" },
  ])(
    "classifies wake HTTP $status as $expectedReason without reading body",
    async ({ status, mode, expectedReason }) => {
      const readSpy = vi.fn();
      const cancelSpy = vi.fn();
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
        makeHostileResponse({
          status,
          cancelMode: mode,
          onCancel: cancelSpy,
          onRead: readSpy,
        }),
      );

      const reply = await JobHttp.send(
        makeSendOptions({ op: { kind: "wake" }, fetchImpl }),
      );

      expect(reply).toEqual({
        kind: "failure",
        reason: expectedReason,
        status,
        data: null,
      });
      expect(readSpy).not.toHaveBeenCalled();
      expect(cancelSpy).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(reply)).not.toContain(PRIVATE_SENTINEL);
    },
  );

  it("returns network status 0 when fetch rejects or caller aborts", async () => {
    const controller = new AbortController();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error(PRIVATE_SENTINEL))
      .mockImplementationOnce((_input, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        });
      });

    const netReply = await JobHttp.send(
      makeSendOptions({ op: { kind: "wake" }, fetchImpl }),
    );
    expect(netReply).toEqual({
      kind: "failure",
      reason: "network",
      status: 0,
      data: null,
    });
    expect(JSON.stringify(netReply)).not.toContain(PRIVATE_SENTINEL);

    const pending = JobHttp.send(
      makeSendOptions({
        op: { kind: "wake" },
        fetchImpl,
        signal: controller.signal,
      }),
    );
    controller.abort();
    expect(await pending).toEqual({
      kind: "failure",
      reason: "network",
      status: 0,
      data: null,
    });
  });

  it("aborts an HTTP attempt after the 15-second deadline", async () => {
    vi.useFakeTimers();
    try {
      let aborted = false;
      const fetchImpl = vi.fn<typeof fetch>().mockImplementation((_u, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            aborted = true;
            reject(new DOMException("timeout", "AbortError"));
          });
        });
      });

      const pending = JobHttp.send(
        makeSendOptions({ op: { kind: "wake" }, fetchImpl }),
      );
      await vi.advanceTimersByTimeAsync(14_999);
      expect(aborted).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      expect(aborted).toBe(true);
      expect(await pending).toEqual({
        kind: "failure",
        reason: "network",
        status: 0,
        data: null,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
