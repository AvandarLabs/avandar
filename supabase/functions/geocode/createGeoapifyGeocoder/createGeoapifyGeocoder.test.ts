import { prop } from "@avandar/utils";
import { createGeoapifyGeocoder } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder.ts";
import { describe, expect, it, vi } from "vitest";
import type { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";

const ADDRESS = "350 W 46th St, New York";

function _respondWith(body: unknown): typeof fetch {
  return vi.fn(async () => {
    return new Response(JSON.stringify(body), { status: 200 });
  });
}

function _requestedUrl(fetchFn: typeof fetch): URL {
  return new URL(String(vi.mocked(fetchFn).mock.calls[0]![0]));
}

describe("createGeoapifyGeocoder", () => {
  it("maps Geoapify results to candidates", async () => {
    const fetchFn = _respondWith({
      results: [
        {
          formatted:
            "350 West 46th Street, New York, NY 10036, United States of America",
          lat: 40.76,
          lon: -73.99,
          rank: { confidence: 0.95 },
        },
        { formatted: "West 46th Street, New York", lat: 40.75, lon: -73.98 },
      ],
    });
    const geocoder = createGeoapifyGeocoder({ apiKey: "test-key", fetchFn });
    expect(
      await geocoder.search({ text: ADDRESS, biasBox: undefined }),
    ).toEqual([
      {
        label:
          "350 West 46th Street, New York, NY 10036, United States of America",
        latitude: 40.76,
        longitude: -73.99,
        confidence: 0.95,
        hasConfidence: true,
        precision: "unknown",
      },
      {
        label: "West 46th Street, New York",
        latitude: 40.75,
        longitude: -73.98,
        confidence: 0,
        hasConfidence: false,
        precision: "unknown",
      },
    ]);
  });

  describe("match evidence", () => {
    const building = {
      formatted: "Avenida Tomás Valle 631, Lima, Perú",
      lat: -12.01,
      lon: -77.06565,
      result_type: "building",
      street: "Avenida Tomás Valle",
      housenumber: "631",
      city: "Lima",
      place_id: "same-feature",
      rank: { confidence: 0.75, match_type: "full_match" },
    };

    const _searchResults = async (results: unknown[]) => {
      return await createGeoapifyGeocoder({
        apiKey: "k",
        fetchFn: _respondWith({ results }),
      }).search({ text: "Av. Tomás Valle 631" });
    };

    it("retains both equal-score buildings a kilometre apart", async () => {
      const points = await _searchResults([
        building,
        { ...building, lon: -77.05629 },
      ]);
      expect(points.map(prop("longitude"))).toEqual([-77.06565, -77.05629]);
      expect(points.map(prop("precision"))).toEqual(["building", "building"]);
    });

    it("deduplicates the same feature when only one result has a district", async () => {
      const points = await _searchResults([
        { ...building, district: "Lima", suburb: "San Martín" },
        { ...building, suburb: "San Martín" },
      ]);
      expect(points.map(prop("district"))).toEqual(["Lima"]);
    });

    it.each([{ district: "Callao" }, { suburb: "Miraflores" }])(
      "preserves same-point features with conflicting administrative evidence %j",
      async (evidence) => {
        const first = {
          ...building,
          district: "Lima",
          suburb: "San Martín",
        };
        const points = await _searchResults([first, { ...first, ...evidence }]);
        expect(points).toHaveLength(2);
      },
    );

    it("keeps a usable point when other entries have corrupt coordinates", async () => {
      const points = await _searchResults([
        { ...building, lat: 91 },
        building,
        { ...building, lon: -181 },
        { ...building, lat: "12" },
      ]);
      expect(points.map(prop("latitude"))).toEqual([-12.01]);
    });
  });

  it.each([{}, { results: null }, { results: "private address" }, null])(
    "treats a response without a results array as a gateway failure",
    async (body) => {
      const geocoder = createGeoapifyGeocoder({
        apiKey: "k",
        fetchFn: _respondWith(body),
      });
      await expect(geocoder.search({ text: ADDRESS })).rejects.toMatchObject({
        httpCode: 502,
        message: "The address search provider sent an unexpected response.",
      });
    },
  );

  it("asks for at most five JSON results, biased to the map view", async () => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "test-key", fetchFn });
    await geocoder.search({
      text: ADDRESS,
      lang: "en",
      biasBox: { west: -74.1, south: 40.6, east: -73.8, north: 40.9 },
    });
    const url = _requestedUrl(fetchFn);
    expect(url.origin + url.pathname).toBe(
      "https://api.geoapify.com/v1/geocode/search",
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      text: ADDRESS,
      limit: "5",
      format: "json",
      lang: "en",
      apiKey: "test-key",
      bias: "rect:-74.1,40.6,-73.8,40.9",
    });
  });

  it("keeps a typed country in the text and searches worldwide", async () => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await geocoder.search({
      text: "  Av. Tomás Valle 631, Perú  ",
      lang: "es",
    });
    const params = _requestedUrl(fetchFn).searchParams;
    expect(params.get("text")).toBe("Av. Tomás Valle 631, Perú");
    expect(params.get("bias")).toBe("countrycode:none");
    expect(params.has("filter")).toBe(false);
    expect(params.get("lang")).toBe("es");
  });

  it.each([
    { text: "北京市  东城区", lang: "zh" },
    { text: "شارع النيل، القاهرة", lang: "ar" },
  ])("retains the original text and language $lang", async ({ text, lang }) => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await geocoder.search({ text: ` ${text} `, lang });
    const params = _requestedUrl(fetchFn).searchParams;
    expect(params.get("text")).toBe(text);
    expect(params.get("lang")).toBe(lang);
    expect(params.get("bias")).toBe("countrycode:none");
    expect(params.has("filter")).toBe(false);
  });

  it.each(["a", "a".repeat(200)])(
    "sends text-only searches at the API length boundaries worldwide",
    async (text) => {
      const fetchFn = _respondWith({ results: [] });
      const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
      await geocoder.search({ text: ` ${text} ` });
      expect(Object.fromEntries(_requestedUrl(fetchFn).searchParams)).toEqual({
        text,
        limit: "5",
        format: "json",
        apiKey: "k",
        bias: "countrycode:none",
      });
    },
  );

  it("returns no candidates when Geoapify finds nothing", async () => {
    const geocoder = createGeoapifyGeocoder({
      apiKey: "k",
      fetchFn: _respondWith({ results: [] }),
    });
    expect(
      await geocoder.search({ text: ADDRESS, biasBox: undefined }),
    ).toEqual([]);
  });

  it.each([401, 403, 500, 503])(
    "maps upstream %s to a safe 502 without replay",
    async (status) => {
      const fetchFn = vi.fn(async () => {
        return new Response(JSON.stringify({ error: ADDRESS }), { status });
      });
      const geocoder = createGeoapifyGeocoder({
        apiKey: "k",
        fetchFn,
      });
      const error = await geocoder
        .search({ text: ADDRESS, biasBox: undefined })
        .catch((caught: unknown) => {
          return caught;
        });
      if (!(error instanceof Error)) {
        throw new Error("Expected the search to fail.");
      }
      expect(error.message).toBe(
        "The address search provider sent an unexpected response.",
      );
      expect(error).toHaveProperty("httpCode", 502);
      expect(error.message).not.toContain("46th");
      expect(fetchFn).toHaveBeenCalledTimes(1);
    },
  );

  it("fails on a response it does not recognize", async () => {
    const geocoder = createGeoapifyGeocoder({
      apiKey: "k",
      fetchFn: _respondWith({ results: [{ formatted: 3 }] }),
    });
    await expect(
      geocoder.search({ text: ADDRESS, biasBox: undefined }),
    ).rejects.toThrow(
      "The address search provider sent an unexpected response.",
    );
  });

  it("sends an abort signal so a hung provider cannot hang the route", async () => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await geocoder.search({ text: ADDRESS, biasBox: undefined });
    const init = vi.mocked(fetchFn).mock.calls[0]![1];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("does not mistake an upstream TimeoutError exception for the local deadline", async () => {
    const fetchFn = vi.fn(async () => {
      throw new DOMException("signal timed out", "TimeoutError");
    });
    const geocoder = createGeoapifyGeocoder({ apiKey: "secret-key", fetchFn });
    const error = (await geocoder
      .search({ text: ADDRESS, biasBox: undefined })
      .catch((caught: unknown) => {
        return caught;
      })) as AvaHTTPError;
    expect(error.message).toBe(
      "The address search provider could not be reached.",
    );
    expect(error.httpCode).toBe(502);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("hides the key and address when the request fails", async () => {
    const fetchFn = vi.fn(async (url: unknown) => {
      throw new TypeError(`fetch failed for ${String(url)}`);
    });
    const geocoder = createGeoapifyGeocoder({ apiKey: "secret-key", fetchFn });
    const error = (await geocoder
      .search({ text: ADDRESS, biasBox: undefined })
      .catch((caught: unknown) => {
        return caught;
      })) as AvaHTTPError;
    expect(error.message).toBe(
      "The address search provider could not be reached.",
    );
    expect(error.httpCode).toBe(502);
    const serialized = `${error.message}${String(error.cause)}${JSON.stringify(error)}`;
    expect(serialized).not.toContain("secret-key");
    expect(serialized).not.toContain("46th");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("treats a non-JSON 200 body as an unexpected response", async () => {
    const fetchFn = vi.fn(async () => {
      return new Response("<html>oops</html>", { status: 200 });
    });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await expect(
      geocoder.search({ text: ADDRESS, biasBox: undefined }),
    ).rejects.toThrow(
      "The address search provider sent an unexpected response.",
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it.each([
    { west: Number.NaN, south: 0, east: 1, north: 1 },
    { west: -200, south: 0, east: 1, north: 1 },
    { west: 0, south: -91, east: 1, north: 1 },
    { west: 0, south: 0, east: Number.POSITIVE_INFINITY, north: 1 },
    { west: 0, south: 5, east: 1, north: 1 },
    { west: 0, south: 0, east: 0, north: 1 },
    { west: 0, south: 0, east: 1, north: 0 },
    { west: 170, south: 0, east: -170, north: 1 },
    { west: -180, south: -90, east: 180, north: 90 },
    { west: -180, south: -45, east: 180, north: 45 },
  ])("drops an invalid bias box %j", async (biasBox) => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await geocoder.search({ text: ADDRESS, biasBox });
    const params = _requestedUrl(fetchFn).searchParams;
    expect(params.get("bias")).toBe("countrycode:none");
    expect(params.has("filter")).toBe(false);
  });

  it("rejects empty text and text over 200 characters with a 400", async () => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    const errors = await Promise.all(
      ["   ", "a".repeat(201)].map(async (text) => {
        return (await geocoder
          .search({ text, biasBox: undefined })
          .catch((caught: unknown) => {
            return caught;
          })) as AvaHTTPError;
      }),
    );
    errors.forEach((error) => {
      expect(error.httpCode).toBe(400);
      expect(error.message).toBe("The address to search for is not valid.");
    });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("rejects an unsupported language with a 400 before fetching", async () => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await expect(
      geocoder.search({ text: ADDRESS, lang: "es-PE" }),
    ).rejects.toMatchObject({ httpCode: 400 });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("forwards a lowercase country filter with default bias and with a valid bias box", async () => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await geocoder.search({
      text: "Av. Tomás Valle 631",
      lang: "es",
      countryCode: "pe",
    });
    const firstParams = _requestedUrl(fetchFn).searchParams;
    expect(firstParams.get("filter")).toBe("countrycode:pe");
    expect(firstParams.get("lang")).toBe("es");
    expect(firstParams.get("bias")).toBe("countrycode:none");

    await geocoder.search({
      text: "Av. Tomás Valle 631",
      lang: "es",
      countryCode: "pe",
      biasBox: { west: -77.2, south: -12.2, east: -76.9, north: -11.9 },
    });
    const secondParams = new URL(String(vi.mocked(fetchFn).mock.calls[1]![0]))
      .searchParams;
    expect(secondParams.get("filter")).toBe("countrycode:pe");
    expect(secondParams.get("bias")).toBe("rect:-77.2,-12.2,-76.9,-11.9");
  });

  it.each(["PE", "p-", "  ", "p", "per"])(
    "rejects invalid countryCode %j with a 400 before fetching",
    async (countryCode) => {
      const fetchFn = _respondWith({ results: [] });
      const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
      await expect(
        geocoder.search({ text: ADDRESS, countryCode }),
      ).rejects.toMatchObject({
        httpCode: 400,
        message: "The address to search for is not valid.",
      });
      expect(fetchFn).not.toHaveBeenCalled();
    },
  );

  it("uses a trusted baseUrl override with a path prefix and trailing slashes", async () => {
    const fetchFn = _respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({
      apiKey: "k",
      baseUrl: "https://proxy.example.test/geo/prefix///",
      fetchFn,
    });
    await geocoder.search({ text: ADDRESS });
    const url = _requestedUrl(fetchFn);
    expect(`${url.origin}${url.pathname}`).toBe(
      "https://proxy.example.test/geo/prefix/v1/geocode/search",
    );
  });

  it.each([
    "",
    "   ",
    "not-a-url",
    "ftp://proxy.example.test",
    "https://user:secret@proxy.example.test",
    "https://proxy.example.test?token=secret",
    "https://proxy.example.test#secret",
  ])(
    "rejects an invalid baseUrl %j with a sanitized 503 configuration error",
    (baseUrl) => {
      const fetchFn = _respondWith({ results: [] });
      let caught: unknown;
      try {
        createGeoapifyGeocoder({ apiKey: "k", baseUrl, fetchFn });
      } catch (error) {
        caught = error;
      }
      expect(caught).toMatchObject({
        httpCode: 503,
        message: "Address search is not configured.",
      });
      expect(String(caught)).not.toContain("secret");
      expect(fetchFn).not.toHaveBeenCalled();
    },
  );
});
