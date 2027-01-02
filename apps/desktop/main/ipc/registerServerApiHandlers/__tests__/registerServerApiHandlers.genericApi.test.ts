/*
 * Unit tests for generic serverApi.rpc and serverApi.invokeFunction handlers,
 * including geocode sanitization and rejection of direct job bypass requests.
 */

import { format } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import { __setIpcBridgeForTests, callIpc } from "$/platform/ipc/client";
import { ServerApiContracts } from "$/platform/ipc/contracts/ServerApiContracts";
import { createIpcServerApiClient } from "$/ServerApiClient/createIpcServerApiClient";
import {
  JOB_1_ID,
  makeDesktopApiHarness,
  PRIVATE_SENTINEL,
} from "./registerServerApiHandlers.fixtures";

const GEOCODE_BODY = { text: "Rue de Rivoli", lang: "fr" };
const GEOCODE_REQUEST = {
  route: "geocode/search",
  method: "POST",
  body: JSON.stringify(GEOCODE_BODY),
} as const;

function _registerWithFetch(fetchImpl: typeof fetch): void {
  const harness = makeDesktopApiHarness({ apiFetch: fetchImpl });
  harness.authState.accessToken = { token: "test-token", expiresAt: 1000 };
}

describe("registerServerApiHandlers generic API", () => {
  afterEach(() => {
    __setIpcBridgeForTests(undefined);
  });

  it("sends the serialized geocode POST as one JSON object", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ candidates: [] }));
    _registerWithFetch(fetchImpl);
    await expect(
      callIpc(ServerApiContracts.invokeFunction, GEOCODE_REQUEST),
    ).resolves.toEqual({
      data: { candidates: [] },
      status: 200,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe("https://api.example.test/functions/v1/geocode/search");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(GEOCODE_BODY);
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      "Bearer test-token",
    );
    expect(new Headers(init?.headers).get("Content-Type")).toBe(
      "application/json",
    );
  });

  it("rejects a gateway timeout through the full IPC path without private diagnostics", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    try {
      _registerWithFetch(
        vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response(PRIVATE_SENTINEL, { status: 504 })),
      );
      const pending =
        createIpcServerApiClient().invokeFunction(GEOCODE_REQUEST);
      await expect(pending).rejects.toMatchObject({ status: 504 });
      await expect(pending).rejects.not.toThrow(PRIVATE_SENTINEL);
      await expect(pending).rejects.not.toHaveProperty("cause");
      const logs = spies.flatMap((spy) => {
        return spy.mock.calls.map((call) => {
          return format(...call);
        });
      });
      expect(logs.join("\n")).not.toContain(PRIVATE_SENTINEL);
    } finally {
      spies.forEach((spy) => {
        spy.mockRestore();
      });
    }
  });

  it.each([400, 401, 403, 429, 502, 503, 504])(
    "preserves HTTP %i even when a gateway returns HTML",
    async (status) => {
      const response = new Response(`<html>${PRIVATE_SENTINEL}`, { status });
      const readText = vi.spyOn(response, "text");
      const readJson = vi.spyOn(response, "json");
      _registerWithFetch(vi.fn<typeof fetch>().mockResolvedValue(response));
      await expect(
        callIpc(ServerApiContracts.invokeFunction, GEOCODE_REQUEST),
      ).resolves.toEqual({
        status,
        data: null,
      });
      expect(readText).not.toHaveBeenCalled();
      expect(readJson).not.toHaveBeenCalled();
    },
  );

  it.each([
    { header: "15", expected: { retryAfterSeconds: 15 } },
    { header: "0", expected: { retryAfterSeconds: 0 } },
    { header: "-1", expected: null },
    { header: "1.5", expected: null },
    { header: "9999999999999999999", expected: null },
    { header: PRIVATE_SENTINEL, expected: null },
  ])(
    "sends only a validated Retry-After delay for $header",
    async ({ header, expected }) => {
      const response = new Response(PRIVATE_SENTINEL, {
        status: 429,
        headers: { "Retry-After": header },
      });
      _registerWithFetch(vi.fn<typeof fetch>().mockResolvedValue(response));
      await expect(
        callIpc(ServerApiContracts.invokeFunction, GEOCODE_REQUEST),
      ).resolves.toEqual({
        status: 429,
        data: expected,
      });
    },
  );

  it("only forwards Retry-After on 429", async () => {
    _registerWithFetch(
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response(PRIVATE_SENTINEL, {
          status: 503,
          headers: { "Retry-After": "15" },
        }),
      ),
    );
    await expect(
      callIpc(ServerApiContracts.invokeFunction, GEOCODE_REQUEST),
    ).resolves.toEqual({
      status: 503,
      data: null,
    });
  });

  it("reports a transport error without crossing IPC with its message", async () => {
    _registerWithFetch(
      vi.fn<typeof fetch>().mockRejectedValue(new Error(PRIVATE_SENTINEL)),
    );
    await expect(
      callIpc(ServerApiContracts.invokeFunction, GEOCODE_REQUEST),
    ).resolves.toEqual({
      status: 0,
      data: null,
    });
  });

  it.each([
    PRIVATE_SENTINEL,
    JSON.stringify({ message: PRIVATE_SENTINEL }),
    "",
  ])(
    "reports an invalid success body as a sanitized 502 (%s)",
    async (value) => {
      _registerWithFetch(
        vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response(value, { status: 200 })),
      );
      await expect(
        callIpc(ServerApiContracts.invokeFunction, GEOCODE_REQUEST),
      ).resolves.toEqual({
        status: 502,
        data: null,
      });
    },
  );

  it("preserves the existing body and result contract of other functions", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ ok: true }));
    _registerWithFetch(fetchImpl);
    await expect(
      callIpc(ServerApiContracts.invokeFunction, {
        ...GEOCODE_REQUEST,
        route: "other/search",
      }),
    ).resolves.toEqual({ status: 200, data: { ok: true } });
    expect(fetchImpl.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify(GEOCODE_REQUEST.body),
    );
  });

  it.each(["foo?bar", "foo#bar", "folder/item", "100% ready"])(
    "allows benign encoded pathParam %s on non-job edge routes",
    async (itemId) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ ok: true }));
      _registerWithFetch(fetchImpl);
      await expect(
        callIpc(ServerApiContracts.invokeFunction, {
          route: "other/items/:itemId",
          method: "GET",
          pathParams: { itemId },
        }),
      ).resolves.toEqual({ status: 200, data: { ok: true } });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(fetchImpl.mock.calls[0]?.[0]).toBe(
        `https://api.example.test/functions/v1/other/items/${encodeURIComponent(itemId)}`,
      );
    },
  );

  it("preserves the existing error contract of other functions", async () => {
    _registerWithFetch(
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response('{"message":"ordinary error"}', { status: 500 }),
        ),
    );
    await expect(
      callIpc(ServerApiContracts.invokeFunction, {
        ...GEOCODE_REQUEST,
        route: "other/search",
      }),
    ).rejects.toThrow("serverApi.invokeFunction('other/search') failed: 500");
  });

  it("preserves the RPC body and result contract", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ ok: true }));
    _registerWithFetch(fetchImpl);
    await expect(
      callIpc(ServerApiContracts.rpc, {
        name: "healthcheck",
        args: { verbose: true },
      }),
    ).resolves.toEqual({ ok: true });
    expect(fetchImpl.mock.calls[0]?.[1]?.body).toBe('{"verbose":true}');
  });

  it.each([
    { route: "jobs/wake" },
    { route: "/jobs/wake" },
    { route: "JOBS/WAKE" },
    { route: "jobs/:op", pathParams: { op: "wake" } },
    { route: "other/../jobs/wake" },
    { route: "jobs/%77ake" },
    { route: "%6aobs/wake/%ZZ" },
    { route: "../../rest/v1/rpc/rpc_background_jobs__cancel" },
    { route: "../../rest/v1/background_jobs" },
    {
      route: ":a/:b/rest/v1/background_jobs",
      pathParams: { a: "..", b: ".." },
    },
    { route: "%2e%2e/%2e%2e/rest/v1/background_jobs" },
    { route: "foo%3f/../jobs/wake" },
    { route: "foo%23/../../../rest/v1/rpc/rpc_background_jobs__cancel" },
    { route: "foo%23/../../../rest/v1/background_jobs" },
    { route: "foo%23/%2e%2e/%2e%2e/%2e%2e/rest/v1/background_jobs" },
    { route: ":a/:b/jobs/wake", pathParams: { a: "foo?", b: ".." } },
    { route: "%252e%252e/%252e%252e/rest/v1/background_jobs" },
    { route: "%256aobs/wake" },
    { route: "foo%252f..%252fjobs/wake" },
    { route: "jobs%00/wake" },
    { route: "other/search?" },
    { route: "other/search#" },
    {
      route: ":a/:b/rest/v1/background_jobs",
      pathParams: { a: "%2e%2e", b: "%2e%2e" },
    },
  ])(
    "rejects direct generic invokeFunction bypass for $route without calling fetch",
    async (request) => {
      const fetchImpl = vi.fn<typeof fetch>();
      _registerWithFetch(fetchImpl);
      await expect(
        callIpc(ServerApiContracts.invokeFunction, {
          ...request,
          method: "POST",
        }),
      ).rejects.toThrow(/not allowed/i);
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each([
    "rpc_background_jobs__cancel",
    "rpc_background_jobs__start_geocode_dataset",
    "  RPC_BACKGROUND_JOBS__CANCEL  ",
    "public.rpc_background_jobs__cancel",
    "..",
    "../background_jobs",
    "x/../rpc_background_jobs__cancel",
    "/rpc_background_jobs__cancel",
    "../../../functions/v1/jobs/wake",
  ])(
    "rejects direct generic RPC bypass for %s without calling fetch",
    async (name) => {
      const fetchImpl = vi.fn<typeof fetch>();
      _registerWithFetch(fetchImpl);
      await expect(
        callIpc(ServerApiContracts.rpc, { name, args: { p_job_id: JOB_1_ID } }),
      ).rejects.toThrow(/not allowed/i);
      expect(fetchImpl).not.toHaveBeenCalled();
    },
  );
});
