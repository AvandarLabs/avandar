/**
 * Tests provider confidence in geocode chain outcomes: the
 * minimum at level 0 and the handling of invalid values at every level.
 */
import { describe, expect, it } from "vitest";
import {
  makeChain,
  makeFoundResult,
} from "$/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/__tests__/makeGeocodeOutcomeFromChainAndResults.fixtures.ts";
import { makeGeocodeOutcomeFromChainAndResults } from "$/utils/geocoding/makeGeocodeOutcomeFromChainAndResults/makeGeocodeOutcomeFromChainAndResults.ts";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types.ts";

describe("makeGeocodeOutcomeFromChainAndResults", () => {
  it("accepts a level 0 match at the minimum confidence threshold of 0.4", () => {
    const chain = makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Av Larco 123, Miraflores, Lima, Peru",
        makeFoundResult({
          text: "Av Larco 123, Miraflores, Lima, Peru",
          confidence: 0.4,
          resultType: "street",
          label: "Av Larco, Miraflores",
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
    const chain = makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Av Larco 123, Miraflores, Lima, Peru",
        makeFoundResult({
          text: "Av Larco 123, Miraflores, Lima, Peru",
          confidence: 0.399,
        }),
      ],
    ]);

    expect(
      makeGeocodeOutcomeFromChainAndResults({ chain, resultsByText }),
    ).toEqual({
      kind: "needsLookup",
      text: "Miraflores, Lima, Peru",
    });
  });

  it("falls through from level 0 when confidence is out of range, missing, or non-finite", () => {
    const chain = makeChain([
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
          makeFoundResult({
            text: "Av Larco 123, Miraflores, Lima, Peru",
            confidence,
          }),
        ],
      ]);

      expect(
        makeGeocodeOutcomeFromChainAndResults({ chain, resultsByText }),
      ).toEqual({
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
      const chain = makeChain([{ level, text: "Lima, Peru" }]);

      outOfRangeConfidences.forEach((confidence) => {
        const resultsByText = new Map<string, GeocodeLookupResult>([
          [
            "Lima, Peru",
            makeFoundResult({
              text: "Lima, Peru",
              confidence,
              resultType: "city",
              label: "Lima",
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
      const chain = makeChain([{ level, text: "Lima, Peru" }]);

      [0, 1].forEach((confidence) => {
        const resultsByText = new Map<string, GeocodeLookupResult>([
          [
            "Lima, Peru",
            makeFoundResult({
              text: "Lima, Peru",
              confidence,
              resultType: "city",
              label: "Lima",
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
    const chain = makeChain([
      { level: 0, text: "Av Larco 123, Miraflores, Lima, Peru" },
      { level: 1, text: "Miraflores, Lima, Peru" },
    ]);
    const resultsByText = new Map<string, GeocodeLookupResult>([
      [
        "Av Larco 123, Miraflores, Lima, Peru",
        makeFoundResult({
          text: "Av Larco 123, Miraflores, Lima, Peru",
          confidence: 0.399,
        }),
      ],
      [
        "Miraflores, Lima, Peru",
        makeFoundResult({
          text: "Miraflores, Lima, Peru",
          latitude: -12.119,
          longitude: -77.031,
          confidence: 0.2,
          resultType: "county",
          label: "Miraflores, Lima",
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
    const chain = makeChain([{ level: 1, text: "Miraflores, Lima, Peru" }]);

    const zeroConfidence = new Map<string, GeocodeLookupResult>([
      [
        "Miraflores, Lima, Peru",
        makeFoundResult({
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
        makeFoundResult({
          text: "Miraflores, Lima, Peru",
          confidence: undefined,
          resultType: undefined,
          label: "Miraflores",
        }),
      ],
    ]);

    expect(
      makeGeocodeOutcomeFromChainAndResults({
        chain,
        resultsByText: zeroConfidence,
      }),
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
      makeGeocodeOutcomeFromChainAndResults({
        chain,
        resultsByText: missingConfidence,
      }),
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
    const chain = makeChain([{ level: 2, text: "Lima, Peru" }]);
    const zeroConfidence = new Map<string, GeocodeLookupResult>([
      [
        "Lima, Peru",
        makeFoundResult({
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
        makeFoundResult({
          text: "Lima, Peru",
          confidence: undefined,
          resultType: "state",
          label: "Lima",
        }),
      ],
    ]);

    expect(
      makeGeocodeOutcomeFromChainAndResults({
        chain,
        resultsByText: zeroConfidence,
      }),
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
      makeGeocodeOutcomeFromChainAndResults({
        chain,
        resultsByText: missingConfidence,
      }),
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
});
