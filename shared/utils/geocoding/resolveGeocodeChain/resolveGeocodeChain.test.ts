import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "../geocodeResolution.types.ts";
import type { GeocodeChain } from "../geocoding.types.ts";
import { resolveGeocodeChain } from "./resolveGeocodeChain.ts";

function _makeChain(levels: GeocodeChain["levels"]): GeocodeChain {
  return {
    addressKey: "av larco 123, miraflores, lima",
    addressText: "Av Larco 123, Miraflores, Lima",
    levels,
  };
}

function _makeFoundResult(
  overrides: Partial<GeocodeLookupResult> & { text: string },
): GeocodeLookupResult {
  return {
    isFound: true,
    latitude: -12.1211,
    longitude: -77.0297,
    label: "Av Larco 123, Miraflores, Lima, Peru",
    confidence: 0.9,
    resultType: "building",
    ...overrides,
  };
}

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

describe("resolveGeocodeChain", () => {
  it("requests lookup for the first level when resultsByText is empty", () => {
    const chain = _makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);

    expect(resolveGeocodeChain({ chain, resultsByText: new Map() })).toEqual({
      kind: "needsLookup",
      text: chain.levels[0]!.text,
    });
  });

  it("does not skip an unanswered earlier level when a later level is already known", () => {
    const chain = _makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Miraflores, Lima, Peru",
        _makeFoundResult({
          text: "Miraflores, Lima, Peru",
          resultType: "district",
        }),
      ],
    ]);

    expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
      kind: "needsLookup",
      text: "Av Larco 123, Miraflores, Lima, Peru",
    });
  });

  it("accepts a level 0 match at the minimum confidence threshold of 0.4", () => {
    const chain = _makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Av Larco 123, Miraflores, Lima, Peru",
        _makeFoundResult({
          text: "Av Larco 123, Miraflores, Lima, Peru",
          confidence: 0.4,
          resultType: "street",
          label: "Av Larco, Miraflores",
        }),
      ],
    ]);

    expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "found",
        latitude: -12.1211,
        longitude: -77.0297,
        precision: "street",
        matchedLevel: 0,
        matchedLabel: "Av Larco, Miraflores",
        confidence: 0.4,
      },
    });
  });

  it("falls through from level 0 when confidence is 0.399", () => {
    const chain = _makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Av Larco 123, Miraflores, Lima, Peru",
        _makeFoundResult({
          text: "Av Larco 123, Miraflores, Lima, Peru",
          confidence: 0.399,
        }),
      ],
    ]);

    expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
      kind: "needsLookup",
      text: "Miraflores, Lima, Peru",
    });
  });

  it("falls through from level 0 when confidence is out of range, missing, or non-finite", () => {
    const chain = _makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const invalidConfidences = [
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      -0.1,
      1.2,
    ];

    invalidConfidences.forEach((confidence) => {
      const resultsByText = new Map<string, GeocodeLookupResult>([
        [
          "Av Larco 123, Miraflores, Lima, Peru",
          _makeFoundResult({
            text: "Av Larco 123, Miraflores, Lima, Peru",
            confidence,
          }),
        ],
      ]);

      expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
        kind: "needsLookup",
        text: "Miraflores, Lima, Peru",
      });
    });
  });

  it("normalizes out-of-range or non-finite confidence to undefined at levels 1 and 2", () => {
    const levels = [1, 2];
    const outOfRangeConfidences = [
      -0.1,
      1.2,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];

    levels.forEach((level) => {
      const chain = _makeChain([{ level, text: "Lima, Peru" }]);

      outOfRangeConfidences.forEach((confidence) => {
        const resultsByText = new Map<string, GeocodeLookupResult>([
          [
            "Lima, Peru",
            _makeFoundResult({
              text: "Lima, Peru",
              confidence,
              resultType: "city",
              label: "Lima",
            }),
          ],
        ]);

        expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
          kind: "resolved",
          address: {
            addressKey: chain.addressKey,
            addressText: chain.addressText,
            status: "found",
            latitude: -12.1211,
            longitude: -77.0297,
            precision: "district",
            matchedLevel: level,
            matchedLabel: "Lima",
            confidence: undefined,
          },
        });
      });
    });
  });

  it("preserves boundary confidence values 0 and 1 at levels 1 and 2", () => {
    const levels = [1, 2];

    levels.forEach((level) => {
      const chain = _makeChain([{ level, text: "Lima, Peru" }]);

      [0, 1].forEach((confidence) => {
        const resultsByText = new Map<string, GeocodeLookupResult>([
          [
            "Lima, Peru",
            _makeFoundResult({
              text: "Lima, Peru",
              confidence,
              resultType: "city",
              label: "Lima",
            }),
          ],
        ]);

        expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
          kind: "resolved",
          address: {
            addressKey: chain.addressKey,
            addressText: chain.addressText,
            status: "found",
            latitude: -12.1211,
            longitude: -77.0297,
            precision: "district",
            matchedLevel: level,
            matchedLabel: "Lima",
            confidence,
          },
        });
      });
    });
  });

  it("resolves at level 1 when level 0 has low confidence and level 1 matches", () => {
    const chain = _makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Av Larco 123, Miraflores, Lima, Peru",
        _makeFoundResult({
          text: "Av Larco 123, Miraflores, Lima, Peru",
          confidence: 0.399,
        }),
      ],
      [
        "Miraflores, Lima, Peru",
        _makeFoundResult({
          text: "Miraflores, Lima, Peru",
          latitude: -12.119,
          longitude: -77.031,
          confidence: 0.2,
          resultType: "county",
          label: "Miraflores, Lima",
        }),
      ],
    ]);

    expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "found",
        latitude: -12.119,
        longitude: -77.031,
        precision: "district",
        matchedLevel: 1,
        matchedLabel: "Miraflores, Lima",
        confidence: 0.2,
      },
    });
  });

  it("accepts a level 1 first entry with zero or undefined confidence", () => {
    const chain = _makeChain([{ level: 1, text: "Miraflores, Lima, Peru" }]);

    const zeroConfidence = new Map<string, GeocodeLookupResult>([
      [
        "Miraflores, Lima, Peru",
        _makeFoundResult({
          text: "Miraflores, Lima, Peru",
          confidence: 0,
          resultType: "district",
          label: "Miraflores",
        }),
      ],
    ]);
    const missingConfidence = new Map<string, GeocodeLookupResult>([
      [
        "Miraflores, Lima, Peru",
        _makeFoundResult({
          text: "Miraflores, Lima, Peru",
          confidence: undefined,
          resultType: undefined,
          label: "Miraflores",
        }),
      ],
    ]);

    expect(
      resolveGeocodeChain({ chain, resultsByText: zeroConfidence }),
    ).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "found",
        latitude: -12.1211,
        longitude: -77.0297,
        precision: "district",
        matchedLevel: 1,
        matchedLabel: "Miraflores",
        confidence: 0,
      },
    });
    expect(
      resolveGeocodeChain({ chain, resultsByText: missingConfidence }),
    ).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "found",
        latitude: -12.1211,
        longitude: -77.0297,
        precision: "district",
        matchedLevel: 1,
        matchedLabel: "Miraflores",
        confidence: undefined,
      },
    });
  });

  it("accepts a level 2 first entry with zero or undefined confidence", () => {
    const chain = _makeChain([{ level: 2, text: "Lima, Peru" }]);
    const zeroConfidence = new Map<string, GeocodeLookupResult>([
      [
        "Lima, Peru",
        _makeFoundResult({
          text: "Lima, Peru",
          confidence: 0,
          resultType: "state",
          label: "Lima",
        }),
      ],
    ]);
    const missingConfidence = new Map<string, GeocodeLookupResult>([
      [
        "Lima, Peru",
        _makeFoundResult({
          text: "Lima, Peru",
          confidence: undefined,
          resultType: "state",
          label: "Lima",
        }),
      ],
    ]);

    expect(
      resolveGeocodeChain({ chain, resultsByText: zeroConfidence }),
    ).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "found",
        latitude: -12.1211,
        longitude: -77.0297,
        precision: "region",
        matchedLevel: 2,
        matchedLabel: "Lima",
        confidence: 0,
      },
    });
    expect(
      resolveGeocodeChain({ chain, resultsByText: missingConfidence }),
    ).toEqual({
      kind: "resolved",
      address: {
        addressKey: chain.addressKey,
        addressText: chain.addressText,
        status: "found",
        latitude: -12.1211,
        longitude: -77.0297,
        precision: "region",
        matchedLevel: 2,
        matchedLabel: "Lima",
        confidence: undefined,
      },
    });
  });

  it("rejects non-finite, missing, and out-of-range WGS84 coordinates", () => {
    const chain = _makeChain([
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
        ["L0", _makeFoundResult({ text: "L0", latitude, longitude })],
      ]);

      expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
        kind: "needsLookup",
        text: "L1",
      });
    });
  });

  it("accepts exact WGS84 boundary coordinates", () => {
    const chain = _makeChain([{ level: 0, text: "South Pole Edge" }]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "South Pole Edge",
        _makeFoundResult({
          text: "South Pole Edge",
          latitude: -90,
          longitude: 180,
          confidence: 0.8,
        }),
      ],
    ]);

    expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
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
    const chain = _makeChain([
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

    expect(resolveGeocodeChain({ chain, resultsByText })).toEqual({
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
