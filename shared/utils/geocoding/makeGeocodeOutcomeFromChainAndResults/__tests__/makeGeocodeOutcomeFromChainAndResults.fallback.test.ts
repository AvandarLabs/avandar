/**
 * Tests how geocode chain outcomes walk fallback levels, validate
 * coordinates, and reports a chain with no match.
 */
import { describe, expect, it } from "vitest";
import {
  makeChain,
  makeFoundResult,
} from "$/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/__tests__/makeGeocodeOutcomeFromChainAndResults.fixtures.ts";
import { makeGeocodeOutcomeFromChainAndResults } from "$/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/makeGeocodeOutcomeFromChainAndResults.ts";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types.ts";

function _makeMissResult(text: string): GeocodeLookupResult {
  return {
    text,
    isFound: false,
    latitude: undefined,
    longitude: undefined,
    label: undefined,
    confidence: undefined,
    resultType: undefined,
  };
}

describe("makeGeocodeOutcomeFromChainAndResults", () => {
  it("requests lookup for the first level when resultsByText is empty", () => {
    const chain = makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);

    expect(
      makeGeocodeOutcomeFromChainAndResults({
        chain,
        resultsByText: new Map(),
      }),
    ).toEqual({
      kind: "needsLookup",
      text: chain.levels[0]!.text,
    });
  });

  it("does not skip an unanswered earlier level when a later level is already known", () => {
    const chain = makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Miraflores, Lima, Peru",
        makeFoundResult({
          text: "Miraflores, Lima, Peru",
          resultType: "district",
        }),
      ],
    ]);

    expect(
      makeGeocodeOutcomeFromChainAndResults({ chain, resultsByText }),
    ).toEqual({
      kind: "needsLookup",
      text: "Av Larco 123, Miraflores, Lima, Peru",
    });
  });

  it("rejects non-finite, missing, and out-of-range WGS84 coordinates", () => {
    const chain = makeChain([
      { level: 0, text: "L0" },
      { level: 1, text: "L1" },
    ]);
    const invalidCoords = [
      { latitude: undefined, longitude: 0 },
      { latitude: 0, longitude: undefined },
      { latitude: Number.NaN, longitude: 0 },
      { latitude: 0, longitude: Number.POSITIVE_INFINITY },
      { latitude: Number.NEGATIVE_INFINITY, longitude: 0 },
      { latitude: -90.0001, longitude: 0 },
      { latitude: 90.0001, longitude: 0 },
      { latitude: 0, longitude: -180.0001 },
      { latitude: 0, longitude: 180.0001 },
    ];

    invalidCoords.forEach(({ latitude, longitude }) => {
      const resultsByText = new Map<string, GeocodeLookupResult>([
        ["L0", makeFoundResult({ text: "L0", latitude, longitude })],
      ]);

      expect(
        makeGeocodeOutcomeFromChainAndResults({ chain, resultsByText }),
      ).toEqual({
        kind: "needsLookup",
        text: "L1",
      });
    });
  });

  it("accepts exact WGS84 boundary coordinates", () => {
    const chain = makeChain([{ level: 0, text: "South Pole Edge" }]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "South Pole Edge",
        makeFoundResult({
          text: "South Pole Edge",
          latitude: -90,
          longitude: 180,
          confidence: 0.8,
        }),
      ],
    ]);

    expect(
      makeGeocodeOutcomeFromChainAndResults({ chain, resultsByText }),
    ).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "found",
        latitude: -90,
        longitude: 180,
        precision: "address",
        matchedLevel: 0,
        matchedLabel: "Av Larco 123, Miraflores, Lima, Peru",
        confidence: 0.8,
      },
    });
  });

  it("returns not_found with undefined match fields when every level misses", () => {
    const chain = makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
      { level: 2, text: "Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Av Larco 123, Miraflores, Lima, Peru",
        _makeMissResult("Av Larco 123, Miraflores, Lima, Peru"),
      ],
      ["Miraflores, Lima, Peru", _makeMissResult("Miraflores, Lima, Peru")],
      ["Lima, Peru", _makeMissResult("Lima, Peru")],
    ]);

    expect(
      makeGeocodeOutcomeFromChainAndResults({ chain, resultsByText }),
    ).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "not_found",
        latitude: undefined,
        longitude: undefined,
        precision: undefined,
        matchedLevel: undefined,
        matchedLabel: undefined,
        confidence: undefined,
      },
    });
  });
});
