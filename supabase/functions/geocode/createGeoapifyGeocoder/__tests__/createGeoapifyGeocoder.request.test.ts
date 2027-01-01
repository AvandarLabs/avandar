import {
  ADDRESS,
  respondWith,
} from "@sbfn/geocode/createGeoapifyGeocoder/__tests__/createGeoapifyGeocoder.fixtures.ts";
/**
 * Unit tests for the request `createGeoapifyGeocoder` sends to Geoapify,
 * covering search parameters, input validation, and the base URL.
 */
import { createGeoapifyGeocoder } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder.ts";
import { describe, expect, it, vi } from "vitest";
import type { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";

function _requestedUrl(fetchFn: typeof fetch): URL {
  return new URL(String(vi.mocked(fetchFn).mock.calls[0]![0]));
}

describe("createGeoapifyGeocoder", () => {
  it("asks for at most five JSON results, biased to the map view", async () => {
    const fetchFn = respondWith({ results: [] });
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
    const fetchFn = respondWith({ results: [] });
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
    const fetchFn = respondWith({ results: [] });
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
      const fetchFn = respondWith({ results: [] });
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

  it("sends an abort signal so a hung provider cannot hang the route", async () => {
    const fetchFn = respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await geocoder.search({ text: ADDRESS, biasBox: undefined });
    const init = vi.mocked(fetchFn).mock.calls[0]![1];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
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
    const fetchFn = respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await geocoder.search({ text: ADDRESS, biasBox });
    const params = _requestedUrl(fetchFn).searchParams;
    expect(params.get("bias")).toBe("countrycode:none");
    expect(params.has("filter")).toBe(false);
  });

  it("rejects empty text and text over 200 characters with a 400", async () => {
    const fetchFn = respondWith({ results: [] });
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
    const fetchFn = respondWith({ results: [] });
    const geocoder = createGeoapifyGeocoder({ apiKey: "k", fetchFn });
    await expect(
      geocoder.search({ text: ADDRESS, lang: "es-PE" }),
    ).rejects.toMatchObject({ httpCode: 400 });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("forwards a lowercase country filter with default bias and with a valid bias box", async () => {
    const fetchFn = respondWith({ results: [] });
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
      const fetchFn = respondWith({ results: [] });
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
    const fetchFn = respondWith({ results: [] });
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
      const fetchFn = respondWith({ results: [] });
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
