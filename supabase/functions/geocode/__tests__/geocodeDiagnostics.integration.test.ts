import { inspect } from "node:util";
import { createGeoapifyGeocoder } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder.ts";
import { fetchGeoapifyResults } from "@sbfn/geocode/createGeoapifyGeocoder/fetchGeoapifyResults.ts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PRIVATE_SENTINEL = "synthetic-address-diagnostic-sentinel";
const API_KEY = "synthetic-provider-key";
const BUILDING = {
  formatted: `${PRIVATE_SENTINEL}-label`,
  lat: 12.345678,
  lon: -87.654321,
  result_type: "building",
  place_id: `${PRIVATE_SENTINEL}-feature`,
};

function _search({
  fetchFn,
  signal,
}: {
  fetchFn: typeof fetch;
  signal?: AbortSignal;
}) {
  return createGeoapifyGeocoder({ apiKey: API_KEY, fetchFn }).search({
    text: PRIVATE_SENTINEL,
    biasBox: {
      west: -88.765432,
      east: -86.765432,
      south: 11.234567,
      north: 13.234567,
    },
    lang: "es",
    signal,
  });
}

describe("address provider diagnostics", () => {
  const logCalls: unknown[][] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    logCalls.length = 0;
    (["log", "info", "warn", "error", "debug"] as const).forEach((method) => {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        logCalls.push(args);
      });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    const serializedLogs =
      JSON.stringify(logCalls) + inspect(logCalls, { depth: null });
    [
      PRIVATE_SENTINEL,
      API_KEY,
      "12.345678",
      "-87.654321",
      "-88.765432",
      "11.234567",
      "api.geoapify.com",
    ].forEach((privateValue) => {
      expect(serializedLogs).not.toContain(privateValue);
    });
  });

  it("counts the second attempt once after a 12-second timeout and 500 ms recovery", async () => {
    const firstFetch = Promise.withResolvers<Response>();
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(firstFetch.promise)
      .mockImplementationOnce(async () => {
        await new Promise((resolve) => {
          setTimeout(resolve, 500);
        });
        return Response.json({ results: [BUILDING] });
      });
    const search = _search({ fetchFn });
    await vi.advanceTimersByTimeAsync(12000);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(logCalls).toEqual([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(await search).toMatchObject([{ precision: "building" }]);
    expect(logCalls).toEqual([
      [
        "Geocode search summary",
        {
          outcome: "success",
          elapsedMs: 12500,
          attempts: 2,
          precision: { building: 1 },
        },
      ],
    ]);
    firstFetch.resolve(Response.json({ results: [BUILDING] }));
    await vi.advanceTimersByTimeAsync(0);
    expect(logCalls).toHaveLength(1);
  });

  it("counts only normalized precision keys for distinct usable matches", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        results: [
          BUILDING,
          BUILDING,
          { ...BUILDING, lon: -88, result_type: PRIVATE_SENTINEL },
          { ...BUILDING, lat: 91 },
        ],
      }),
    );
    expect(await _search({ fetchFn })).toHaveLength(2);
    expect(logCalls).toEqual([
      [
        "Geocode search summary",
        {
          outcome: "success",
          elapsedMs: 0,
          attempts: 1,
          precision: { building: 1, unknown: 1 },
        },
      ],
    ]);
  });

  it("reports an empty result as its own outcome", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ results: [] }));
    await expect(_search({ fetchFn })).resolves.toEqual([]);
    expect(logCalls).toEqual([
      [
        "Geocode search summary",
        {
          outcome: "empty",
          elapsedMs: 0,
          attempts: 1,
          precision: {},
        },
      ],
    ]);
  });

  it.each([
    { status: 429, outcome: "quota", expectedCode: 429 },
    { status: 503, outcome: "provider_failure", expectedCode: 502 },
    { status: 200, outcome: "provider_failure", expectedCode: 502 },
  ])(
    "reports a private upstream $status response as $outcome",
    async ({ status, outcome, expectedCode }) => {
      const fetchFn = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(JSON.stringify({ error: PRIVATE_SENTINEL }), { status }),
        );
      await expect(_search({ fetchFn })).rejects.toMatchObject({
        httpCode: expectedCode,
      });
      expect(logCalls).toEqual([
        [
          "Geocode search summary",
          {
            outcome,
            elapsedMs: 0,
            attempts: 1,
            precision: {},
          },
        ],
      ]);
    },
  );

  it("reports a network failure without logging the URL or exception cause", async () => {
    const fetchFn = vi.fn<typeof fetch>(async (url) => {
      throw new Error(String(url), { cause: new Error(PRIVATE_SENTINEL) });
    });
    await expect(_search({ fetchFn })).rejects.toMatchObject({ httpCode: 502 });
    expect(logCalls).toEqual([
      [
        "Geocode search summary",
        {
          outcome: "provider_failure",
          elapsedMs: 0,
          attempts: 1,
          precision: {},
        },
      ],
    ]);
  });

  it.each([
    { abortAt: 0, attempts: 0 },
    { abortAt: 300, attempts: 1 },
  ])(
    "reports cancellation at $abortAt ms with $attempts fetch starts",
    async ({ abortAt, attempts }) => {
      const caller = new AbortController();
      const fetchFn = vi
        .fn<typeof fetch>()
        .mockReturnValue(new Promise(() => {}));
      if (!abortAt) {
        caller.abort(new Error(PRIVATE_SENTINEL));
      }
      const search = _search({ fetchFn, signal: caller.signal }).catch(
        (error: unknown) => {
          return error;
        },
      );
      await vi.advanceTimersByTimeAsync(abortAt);
      caller.abort(new Error(PRIVATE_SENTINEL));
      expect(await search).toMatchObject({ httpCode: 502 });
      expect(fetchFn).toHaveBeenCalledTimes(attempts);
      expect(logCalls).toEqual([
        [
          "Geocode search summary",
          {
            outcome: "cancelled",
            elapsedMs: abortAt,
            attempts,
            precision: {},
          },
        ],
      ]);
    },
  );

  it.each([
    { attempts: 2, deferContinuation: false },
    { attempts: 1, deferContinuation: true },
  ])(
    "reports a terminal timeout with $attempts fetch starts",
    async ({ attempts, deferContinuation }) => {
      const fetchFn = vi
        .fn<typeof fetch>()
        .mockReturnValue(new Promise(() => {}));
      const search = _search({ fetchFn }).catch((error: unknown) => {
        return error;
      });
      if (deferContinuation) {
        vi.advanceTimersByTime(24000);
        await vi.advanceTimersByTimeAsync(0);
      } else {
        await vi.advanceTimersByTimeAsync(24000);
      }
      expect(await search).toMatchObject({ httpCode: 504 });
      expect(fetchFn).toHaveBeenCalledTimes(attempts);
      expect(logCalls).toEqual([
        [
          "Geocode search summary",
          {
            outcome: "timeout",
            elapsedMs: 24000,
            attempts,
            precision: {},
          },
        ],
      ]);
    },
  );

  it("reports an invalid direct search with zero fetch starts", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const provider = createGeoapifyGeocoder({ apiKey: API_KEY, fetchFn });
    await expect(
      provider.search({ text: PRIVATE_SENTINEL.repeat(10) }),
    ).rejects.toMatchObject({ httpCode: 400 });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(logCalls).toEqual([
      [
        "Geocode search summary",
        {
          outcome: "invalid",
          elapsedMs: 0,
          attempts: 0,
          precision: {},
        },
      ],
    ]);
  });

  it("reports an invalid countryCode on direct search with zero fetch starts", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const provider = createGeoapifyGeocoder({ apiKey: API_KEY, fetchFn });
    await expect(
      provider.search({ text: PRIVATE_SENTINEL, countryCode: "PE" }),
    ).rejects.toMatchObject({ httpCode: 400 });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(logCalls).toEqual([
      [
        "Geocode search summary",
        {
          outcome: "invalid",
          elapsedMs: 0,
          attempts: 0,
          precision: {},
        },
      ],
    ]);
  });

  it("keeps the closed precision histogram and omits raw resultType and custom baseUrl from logs", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        results: [
          { ...BUILDING, result_type: "county" },
          { ...BUILDING, lon: -88, result_type: "custom_poi-2" },
        ],
      }),
    );
    const provider = createGeoapifyGeocoder({
      apiKey: API_KEY,
      baseUrl: "https://stub.internal.test/geocode-proxy/",
      fetchFn,
    });
    const candidates = await provider.search({
      text: PRIVATE_SENTINEL,
      countryCode: "pe",
      lang: "es",
    });
    expect(candidates).toMatchObject([
      { precision: "region", resultType: "county" },
      { precision: "unknown", resultType: "custom_poi-2" },
    ]);
    expect(logCalls).toEqual([
      [
        "Geocode search summary",
        {
          outcome: "success",
          elapsedMs: 0,
          attempts: 1,
          precision: { region: 1, unknown: 1 },
        },
      ],
    ]);
    const serialized = JSON.stringify(logCalls);
    expect(serialized).not.toContain("county");
    expect(serialized).not.toContain("custom_poi-2");
    expect(serialized).not.toContain("stub.internal.test");
  });

  it("keeps the provider result when its summary logger throws", async () => {
    vi.mocked(console.log).mockImplementation(() => {
      throw new Error(PRIVATE_SENTINEL);
    });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ results: [BUILDING] }));
    await expect(_search({ fetchFn })).resolves.toMatchObject([
      { precision: "building" },
    ]);
    expect(console.log).toHaveBeenCalledTimes(1);
  });

  it("keeps the normalized failure when its summary logger throws", async () => {
    vi.mocked(console.log).mockImplementation(() => {
      throw new Error(PRIVATE_SENTINEL);
    });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(PRIVATE_SENTINEL, { status: 429 }));
    await expect(_search({ fetchFn })).rejects.toMatchObject({ httpCode: 429 });
    expect(console.log).toHaveBeenCalledTimes(1);
  });

  it("starts the provider fetch even when the attempt observer throws", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ results: [] }));
    const onAttempt = vi.fn(() => {
      throw new Error(PRIVATE_SENTINEL);
    });
    await expect(
      fetchGeoapifyResults({
        url: new URL("https://example.test"),
        fetchFn,
        onAttempt,
      }),
    ).resolves.toEqual({ results: [] });
    expect(onAttempt).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
