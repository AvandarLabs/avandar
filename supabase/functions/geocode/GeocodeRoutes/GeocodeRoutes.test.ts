import { afterEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";
import type {
  GeocodeSearchInput,
  GeocoderProvider,
} from "@sbfn/geocode/GeocoderProvider.types.ts";

vi.mock("@sbfn/_shared/MiniServer/MiniServer.ts", () => {
  return {
    defineRoutes: (functionName: string, routes: Record<string, unknown>) => {
      return { [functionName]: routes };
    },
    POST: () => {
      const handler = {
        action: (action: unknown) => {
          return { state: { action } };
        },
        bodySchema: () => {
          return handler;
        },
      };
      return handler;
    },
  };
});

const { createGeocodeRoutes, GeocodeRoutes, GeocodeSearchBodySchema } =
  await import("@sbfn/geocode/GeocodeRoutes/GeocodeRoutes.ts");

const ADDRESS = "350 W 46th St, New York";

async function _search({
  geocoder,
  input = { text: ADDRESS },
  request = new Request("https://example.test/geocode/search", {
    method: "POST",
  }),
}: {
  geocoder: GeocoderProvider;
  input?: GeocodeSearchInput;
  request?: Request;
}): Promise<unknown> {
  const routes = createGeocodeRoutes({
    getGeocoder: () => {
      return geocoder;
    },
  });
  const { state } = routes.geocode["/search"].POST;
  return await state.action(
    createPartialDoubleForTest<Parameters<typeof state.action>[0]>({
      body: GeocodeSearchBodySchema.parse(input),
      request,
    }),
  );
}

describe("GeocodeRoutes /search", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns the provider's candidates", async () => {
    const candidate = {
      label: "350 W 46th St",
      latitude: 40.76,
      longitude: -73.99,
      confidence: 0.9,
    };
    const result = await _search({
      geocoder: {
        search: vi.fn(async () => {
          return [candidate];
        }),
      },
    });
    expect(result).toEqual({ candidates: [candidate] });
  });

  it("forwards text-only requests to the provider", async () => {
    const search = vi.fn(async () => {
      return [];
    });
    await _search({ geocoder: { search } });
    expect(search).toHaveBeenCalledWith({
      text: ADDRESS,
      signal: expect.any(AbortSignal),
    });
  });

  it("passes the actual request signal to the provider", async () => {
    const caller = new AbortController();
    const request = new Request("https://example.test/geocode/search", {
      signal: caller.signal,
    });
    const search = vi.fn<GeocoderProvider["search"]>(async () => {
      return [];
    });
    await _search({ geocoder: { search }, request });
    const input = search.mock.calls[0]![0];
    expect(input.signal).toBe(request.signal);
    caller.abort();
    expect(request.signal.aborted).toBe(true);
    expect(input).toHaveProperty("signal.aborted", true);
  });

  it.each([
    { lang: "es", text: "Av. Tomás Valle 631, Perú" },
    { lang: "zh", text: "北京市  东城区" },
    { lang: "ar", text: "شارع النيل، القاهرة" },
  ])("forwards the full text and language $lang", async ({ text, lang }) => {
    const search = vi.fn(async () => {
      return [];
    });
    const biasBox = { west: -1, south: 0, east: 1, north: 2 };
    await _search({
      geocoder: { search },
      input: { text: `  ${text}  `, lang, biasBox },
    });
    expect(search).toHaveBeenCalledWith({
      text,
      lang,
      biasBox,
      signal: expect.any(AbortSignal),
    });
  });

  it("never writes the searched text to the logs, even when the provider fails", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {
          return undefined;
        });
      },
    );
    await _search({
      geocoder: {
        search: vi.fn(async () => {
          throw new Error("The address search provider answered 500.");
        }),
      },
    }).catch(() => {
      return undefined;
    });
    const loggedLines = spies.flatMap((spy) => {
      return spy.mock.calls.flat().map(String);
    });
    expect(
      loggedLines.some((line) => {
        return line.includes("46th");
      }),
    ).toBe(false);
  });

  it("trims the text and refuses an empty or overlong search", () => {
    expect(GeocodeSearchBodySchema.parse({ text: "  W 46th St  " }).text).toBe(
      "W 46th St",
    );
    expect(GeocodeSearchBodySchema.safeParse({ text: "   " }).success).toBe(
      false,
    );
    expect(
      GeocodeSearchBodySchema.safeParse({ text: "x".repeat(201) }).success,
    ).toBe(false);
  });

  it.each(["a", "a".repeat(200)])(
    "accepts text at the API length boundaries",
    (text) => {
      expect(GeocodeSearchBodySchema.parse({ text: ` ${text} ` }).text).toBe(
        text,
      );
    },
  );

  it.each(["en", "es", "pt", "fr", "sw", "ar", "zh"])(
    "preserves the supported language %s",
    (lang) => {
      expect(GeocodeSearchBodySchema.parse({ text: ADDRESS, lang })).toEqual({
        text: ADDRESS,
        lang,
      });
    },
  );

  it("refuses a bias box outside WGS 84 bounds", () => {
    expect(
      GeocodeSearchBodySchema.safeParse({
        text: "W 46th St",
        biasBox: { west: -190, south: 40, east: -73, north: 41 },
      }).success,
    ).toBe(false);
  });

  it("preserves and forwards a valid lowercase countryCode", async () => {
    const search = vi.fn(async () => {
      return [];
    });
    await _search({
      geocoder: { search },
      input: { text: ADDRESS, lang: "es", countryCode: "pe" },
    });
    expect(search).toHaveBeenCalledWith({
      text: ADDRESS,
      lang: "es",
      countryCode: "pe",
      signal: expect.any(AbortSignal),
    });
  });

  it.each(["PE", "p-", "  ", "p", "per"])(
    "refuses invalid countryCode %j in the search body schema",
    (countryCode) => {
      expect(
        GeocodeSearchBodySchema.safeParse({ text: ADDRESS, countryCode })
          .success,
      ).toBe(false);
    },
  );

  it("uses GEOAPIFY_BASE_URL from Deno.env when configured on the deployed route", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return Response.json({ results: [] });
    });
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => {
          if (name === "GEOAPIFY_API_KEY") {
            return "env-key";
          }
          if (name === "GEOAPIFY_BASE_URL") {
            return "  https://stub.example.test/geo/  ";
          }
          return undefined;
        },
      },
    });
    vi.stubGlobal("fetch", fetchFn);
    const { state } = GeocodeRoutes.geocode["/search"].POST;
    await state.action(
      createPartialDoubleForTest<Parameters<typeof state.action>[0]>({
        body: GeocodeSearchBodySchema.parse({
          text: ADDRESS,
          countryCode: "pe",
        }),
        request: new Request("https://example.test/geocode/search", {
          method: "POST",
        }),
      }),
    );
    const requestedUrl = new URL(String(fetchFn.mock.calls[0]![0]));
    expect(`${requestedUrl.origin}${requestedUrl.pathname}`).toBe(
      "https://stub.example.test/geo/v1/geocode/search",
    );
    expect(requestedUrl.searchParams.get("filter")).toBe("countrycode:pe");
  });

  it("rejects an invalid GEOAPIFY_BASE_URL from Deno.env with a 503 error", async () => {
    const fetchFn = vi.fn();
    vi.stubGlobal("Deno", {
      env: {
        get: (name: string) => {
          if (name === "GEOAPIFY_API_KEY") {
            return "env-key";
          }
          if (name === "GEOAPIFY_BASE_URL") {
            return "ftp://secret.example.test";
          }
          return undefined;
        },
      },
    });
    vi.stubGlobal("fetch", fetchFn);
    const { state } = GeocodeRoutes.geocode["/search"].POST;
    const error = await Promise.resolve(
      state.action(
        createPartialDoubleForTest<Parameters<typeof state.action>[0]>({
          body: GeocodeSearchBodySchema.parse({ text: ADDRESS }),
          request: new Request("https://example.test/geocode/search", {
            method: "POST",
          }),
        }),
      ),
    ).catch((caught: unknown) => {
      return caught;
    });
    expect(error).toMatchObject({
      httpCode: 503,
      message: "Address search is not configured.",
    });
    expect(String(error)).not.toContain("secret.example.test");
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
