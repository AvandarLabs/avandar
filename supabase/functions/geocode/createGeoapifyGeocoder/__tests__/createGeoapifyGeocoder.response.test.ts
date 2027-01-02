/**
 * Unit tests for how `createGeoapifyGeocoder` turns Geoapify responses into
 * candidates and maps upstream failures to safe errors.
 */
import { prop } from "@avandar/utils";
import {
  ADDRESS,
  respondWith,
} from "@sbfn/geocode/createGeoapifyGeocoder/__tests__/createGeoapifyGeocoder.fixtures.ts";
import { createGeoapifyGeocoder } from "@sbfn/geocode/createGeoapifyGeocoder/createGeoapifyGeocoder.ts";
import { describe, expect, it, vi } from "vitest";
import type { AvaHTTPError } from "@sbfn/_shared/AvaHTTPError.ts";

describe("createGeoapifyGeocoder", () => {
  it("maps Geoapify results to candidates", async () => {
    const fetchFn = respondWith({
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
        fetchFn: respondWith({ results }),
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
        fetchFn: respondWith(body),
      });
      await expect(geocoder.search({ text: ADDRESS })).rejects.toMatchObject({
        httpCode: 502,
        message: "The address search provider sent an unexpected response.",
      });
    },
  );

  it("returns no candidates when Geoapify finds nothing", async () => {
    const geocoder = createGeoapifyGeocoder({
      apiKey: "k",
      fetchFn: respondWith({ results: [] }),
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
      fetchFn: respondWith({ results: [{ formatted: 3 }] }),
    });
    await expect(
      geocoder.search({ text: ADDRESS, biasBox: undefined }),
    ).rejects.toThrow(
      "The address search provider sent an unexpected response.",
    );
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
});
