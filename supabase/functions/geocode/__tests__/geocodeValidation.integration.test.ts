import { format } from "node:util";
import { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";
import { responseError } from "@sbfn/_shared/MiniServer/responseError.ts";
import { parseBodyParams } from "@sbfn/_shared/MiniServer/RouteMethodHelpers.ts";
import { createGeoapifyGeocoder } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder.ts";
import { createGeocodeRoutes } from "@sbfn/geocode/GeocodeRoutes/GeocodeRoutes.ts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";
import type { GeocoderProvider } from "@sbfn/geocode/GeocoderProvider.types.ts";

// Node tests use the installed Zod in place of Deno's npm specifier.
vi.mock("npm:zod@4", async () => {
  return await import("zod");
});
// The parser and route registration are real. The authenticated session and
// privileged client are unavailable outside the edge runtime.
vi.mock("@sbfn/_shared/authMiddleware.ts", () => {
  return { authMiddleware: vi.fn() };
});
vi.mock("@sbfn/_shared/supabase.ts", () => {
  return { SupabaseAdmin: undefined };
});

const PRIVATE_SENTINEL = "synthetic-private-address";

function _createRequest(body: string): Request {
  return new Request("https://example.test/geocode/search", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json" },
  });
}

function _captureConsole(): () => string[] {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map(
    (method) => {
      return vi.spyOn(console, method).mockImplementation(() => {});
    },
  );
  return () => {
    return spies.flatMap((spy) => {
      return spy.mock.calls.map((call) => {
        return format(...call);
      });
    });
  };
}

async function _postSearch({
  request,
  provider,
}: {
  request: Request;
  provider: GeocoderProvider;
}): Promise<Response> {
  const { state } = createGeocodeRoutes({
    getGeocoder: () => {
      return provider;
    },
  }).geocode["/search"].POST;
  try {
    const body = await parseBodyParams(request, state.bodySchema);
    const result = await state.action(
      createPartialDoubleForTest<Parameters<typeof state.action>[0]>({
        body,
        request,
      }),
    );
    return Response.json(result);
  } catch (error) {
    // Authentication uses this fallback for exceptions from the callback.
    return responseError(error, 401);
  }
}

describe("geocode validation at the MiniServer parsing boundary", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it.each([
    { name: "malformed JSON", body: PRIVATE_SENTINEL },
    {
      name: "overlong text",
      body: JSON.stringify({ text: PRIVATE_SENTINEL.repeat(10) }),
    },
    {
      name: "unsupported language",
      body: JSON.stringify({ text: PRIVATE_SENTINEL, lang: PRIVATE_SENTINEL }),
    },
    {
      name: "out-of-range coordinates",
      body: JSON.stringify({
        text: PRIVATE_SENTINEL,
        biasBox: { west: -181, south: 0, east: 10, north: 1 },
      }),
    },
    { name: "empty text", body: JSON.stringify({ text: "   " }) },
    {
      name: "uppercase countryCode",
      body: JSON.stringify({ text: PRIVATE_SENTINEL, countryCode: "PE" }),
    },
    {
      name: "punctuated countryCode",
      body: JSON.stringify({ text: PRIVATE_SENTINEL, countryCode: "p-" }),
    },
    {
      name: "blank countryCode",
      body: JSON.stringify({ text: PRIVATE_SENTINEL, countryCode: "  " }),
    },
    {
      name: "short countryCode",
      body: JSON.stringify({ text: PRIVATE_SENTINEL, countryCode: "p" }),
    },
    {
      name: "long countryCode",
      body: JSON.stringify({ text: PRIVATE_SENTINEL, countryCode: "per" }),
    },
    {
      name: "wrong body shape",
      body: JSON.stringify(PRIVATE_SENTINEL),
    },
  ])("rejects $name with a private 400 response", async ({ body }) => {
    const getLogs = _captureConsole();
    const search = vi.fn(async () => {
      return [];
    });
    const response = await _postSearch({
      request: _createRequest(body),
      provider: { search },
    });
    const responseText = await response.text();
    const loggedAndReturnedText = [...getLogs(), responseText].join("\n");

    expect(response.status).toBe(400);
    expect(search).not.toHaveBeenCalled();
    expect(JSON.parse(responseText)).toEqual({
      error: "Invalid request body.",
    });
    expect(loggedAndReturnedText).not.toContain(PRIVATE_SENTINEL);
  });

  it("passes valid search input through the registered schema", async () => {
    const search = vi.fn(async () => {
      return [];
    });
    const request = _createRequest(
      JSON.stringify({
        text: "  Lima, Perú  ",
        lang: "es",
        countryCode: "pe",
      }),
    );
    const response = await _postSearch({
      request,
      provider: { search },
    });
    expect(response.status).toBe(200);
    expect(search).toHaveBeenCalledWith({
      text: "Lima, Perú",
      lang: "es",
      countryCode: "pe",
      signal: request.signal,
    });
  });

  it.each([
    { header: "15", expected: "15" },
    { header: "Sun, 20 Dec 2026 12:00:15 GMT", expected: "15" },
    { header: "Sunday, 20-Dec-26 12:00:15 GMT", expected: "15" },
    { header: "Friday, 20-Dec-75 12:00:15 GMT", expected: "1546300815" },
    { header: "Sun Dec 20 12:00:15 2026", expected: "15" },
    { header: "Sun, 20 Dec 2026 11:59:59 GMT", expected: "0" },
    { header: "0", expected: "0" },
    { header: null, expected: null },
    { header: "1.5", expected: null },
    { header: "-1", expected: null },
    { header: "99999999999999999999999999", expected: null },
    { header: "Sun, 31 Feb 2026 12:00:15 GMT", expected: null },
    { header: "Sat, 01 Jan 10000 00:00:00 GMT", expected: null },
    { header: "Sat Jan  1 00:00:00 10000", expected: null },
    { header: PRIVATE_SENTINEL, expected: null },
  ])(
    "returns only a safe provider Retry-After delay for $header",
    async ({ header, expected }) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-12-20T12:00:00Z"));
      const getLogs = _captureConsole();
      const fetchFn = vi.fn(async () => {
        return new Response(PRIVATE_SENTINEL, {
          status: 429,
          headers: header === null ? undefined : { "Retry-After": header },
        });
      });
      const response = await _postSearch({
        request: _createRequest(JSON.stringify({ text: PRIVATE_SENTINEL })),
        provider: createGeoapifyGeocoder({ apiKey: "synthetic-key", fetchFn }),
      });
      const responseText = await response.text();
      expect(response.status).toBe(429);
      expect(response.headers.get("Retry-After")).toBe(expected);
      expect(response.headers.get("Access-Control-Expose-Headers")).toBe(
        expected === null ? null : "Retry-After",
      );
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(vi.mocked(console.log).mock.calls).toEqual([
        [
          "Geocode search summary",
          {
            outcome: "quota",
            elapsedMs: 0,
            attempts: 1,
            precision: {},
          },
        ],
      ]);
      const loggedAndReturnedText = [...getLogs(), responseText].join("\n");
      expect(loggedAndReturnedText).not.toContain(PRIVATE_SENTINEL);
      expect(loggedAndReturnedText).not.toContain("synthetic-key");
    },
  );

  it.each([
    { upstreamStatus: 429, responseStatus: 429, retryAfter: "15" },
    { upstreamStatus: 503, responseStatus: 502, retryAfter: null },
  ])(
    "does not replay an observed $responseStatus when its continuation reaches the deadline",
    async ({ upstreamStatus, responseStatus, retryAfter }) => {
      vi.useFakeTimers();
      _captureConsole();
      const startedAt = performance.now();
      const clock = vi.spyOn(performance, "now");
      const body = new ReadableStream({
        cancel: () => {
          // The terminal response has arrived, but its rejection has not
          // reached the retry owner yet. The timer callback is also pending.
          void Promise.resolve().then(() => {
            clock.mockReturnValue(startedAt + 12000);
          });
        },
      });
      const fetchFn = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          new Response(body, {
            status: upstreamStatus,
            headers: { "Retry-After": "15" },
          }),
        )
        .mockResolvedValueOnce(Response.json({ results: [] }));
      const response = await _postSearch({
        request: _createRequest(JSON.stringify({ text: PRIVATE_SENTINEL })),
        provider: createGeoapifyGeocoder({ apiKey: "synthetic-key", fetchFn }),
      });
      expect(response.status).toBe(responseStatus);
      expect(response.headers.get("Retry-After")).toBe(retryAfter);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("prioritizes caller cancellation over an observed rate-limit failure", async () => {
    const caller = new AbortController();
    const body = new ReadableStream({
      cancel: () => {
        void Promise.resolve().then(() => {
          caller.abort(new Error(PRIVATE_SENTINEL));
        });
      },
    });
    _captureConsole();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(body, { status: 429 }));
    const request = new Request(
      _createRequest(JSON.stringify({ text: PRIVATE_SENTINEL })),
      { signal: caller.signal },
    );
    const response = await _postSearch({
      request,
      provider: createGeoapifyGeocoder({ apiKey: "synthetic-key", fetchFn }),
    });
    expect(await response.json()).toEqual({
      error: "Address search was cancelled.",
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it.each([429, 502])(
    "leaves unrelated %s responses free of retry headers",
    (httpCode) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const error = new AvaHTTPError("Unrelated failure.", httpCode);
      const response = responseError(error, 401);
      expect(response.status).toBe(httpCode);
      expect(response.headers.get("Retry-After")).toBeNull();
      expect(response.headers.get("Access-Control-Expose-Headers")).toBeNull();
    },
  );

  it("does not expose a retry delay for a marked non-429 response", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = responseError(
      new AvaHTTPError("Unrelated failure.", 502, 15),
      401,
    );
    expect(response.headers.get("Retry-After")).toBeNull();
    expect(response.headers.get("Access-Control-Expose-Headers")).toBeNull();
  });

  it.each([
    { name: "invalid fields", body: JSON.stringify({ quantity: "many" }) },
    { name: "invalid JSON", body: "malformed" },
  ])(
    "preserves the parser's diagnostic error and fallback for unmarked $name",
    async ({ body }) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const error = await parseBodyParams(
        _createRequest(body),
        z.object({ quantity: z.number() }),
      ).catch((caught: unknown) => {
        return caught;
      });
      const response = responseError(error, 401);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({
        error: expect.stringContaining("Error parsing body params"),
      });
    },
  );
});
