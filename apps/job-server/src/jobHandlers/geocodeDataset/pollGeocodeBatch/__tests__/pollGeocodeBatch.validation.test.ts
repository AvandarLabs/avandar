/**
 * Behavioral tests for `pollGeocodeBatch` exact 1:1 response validation and
 * retry handling when provider responses are corrupt, duplicate, or ambiguous.
 */
import {
  createFakePollHarness,
  DEFAULT_TEXTS,
  makeFoundResult,
  makeNotFoundResult,
} from "@job-server/jobHandlers/geocodeDataset/pollGeocodeBatch/__tests__/pollGeocodeBatch.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

describe("pollGeocodeBatch exact 1:1 result validation", () => {
  it("retries when a ready response contains duplicate texts and succeeds if retry returns exact 1:1 results", async () => {
    const validResults = DEFAULT_TEXTS.map(makeFoundResult);
    let readCount = 0;
    const harness = createFakePollHarness({
      readBatch: async () => {
        readCount += 1;
        if (readCount === 1) {
          return [
            makeFoundResult(DEFAULT_TEXTS[0]!),
            makeFoundResult(DEFAULT_TEXTS[0]!),
          ];
        }
        return validResults;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ kind: "ready", results: validResults });
    expect(harness.readBatch).toHaveBeenCalledTimes(2);
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
  });

  it("rejects responses with unexpected texts and fails as provider_unavailable once retry is exhausted", async () => {
    const harness = createFakePollHarness({
      readBatch: async () => {
        return [
          makeFoundResult(DEFAULT_TEXTS[0]!),
          makeFoundResult("Unexpected Street 999, Cusco"),
        ];
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.readBatch).toHaveBeenCalledTimes(2);
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(2);
  });

  it("rejects responses missing one or more saved batch texts", async () => {
    const harness = createFakePollHarness({
      batch: { retryUsed: true },
      readBatch: async () => {
        return [makeFoundResult(DEFAULT_TEXTS[0]!)];
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      kind: "failed",
      reason: "provider_unavailable",
    });
    expect(harness.readBatch).toHaveBeenCalledTimes(1);
    expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
  });

  it.each<[string, GeocodeLookupResult]>([
    [
      "missing coordinates on found result",
      {
        ...makeFoundResult(DEFAULT_TEXTS[0]!),
        latitude: undefined,
        longitude: undefined,
      },
    ],
    [
      "partial coordinates on found result",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), longitude: undefined },
    ],
    [
      "latitude below -90",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), latitude: -90.001 },
    ],
    [
      "latitude above 90",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), latitude: 90.001 },
    ],
    [
      "longitude below -180",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), longitude: -180.001 },
    ],
    [
      "longitude above 180",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), longitude: 180.001 },
    ],
    [
      "NaN latitude",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), latitude: Number.NaN },
    ],
    [
      "infinite longitude",
      {
        ...makeFoundResult(DEFAULT_TEXTS[0]!),
        longitude: Number.POSITIVE_INFINITY,
      },
    ],
    [
      "confidence above 1",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), confidence: 1.01 },
    ],
    [
      "confidence below 0",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), confidence: -0.01 },
    ],
    [
      "invalid resultType token",
      { ...makeFoundResult(DEFAULT_TEXTS[0]!), resultType: "bad/type" },
    ],
  ])(
    "rejects invalid found entry (%s) as a failed read",
    async (_label, invalidEntry) => {
      const harness = createFakePollHarness({
        batch: { retryUsed: true },
        readBatch: async () => {
          return [invalidEntry, makeFoundResult(DEFAULT_TEXTS[1]!)];
        },
      });

      const outcome = await harness.run();

      expect(outcome).toEqual({
        kind: "failed",
        reason: "provider_unavailable",
      });
      expect(harness.readBatch).toHaveBeenCalledTimes(1);
      expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
    },
  );

  it.each<[string, GeocodeLookupResult]>([
    [
      "not_found with latitude",
      { ...makeNotFoundResult(DEFAULT_TEXTS[0]!), latitude: -12.12 },
    ],
    [
      "not_found with longitude",
      { ...makeNotFoundResult(DEFAULT_TEXTS[0]!), longitude: -77.03 },
    ],
    [
      "not_found with both coordinates",
      {
        ...makeNotFoundResult(DEFAULT_TEXTS[0]!),
        latitude: -12.12,
        longitude: -77.03,
      },
    ],
    [
      "not_found with label",
      { ...makeNotFoundResult(DEFAULT_TEXTS[0]!), label: "Lima, Peru" },
    ],
    [
      "not_found with confidence",
      { ...makeNotFoundResult(DEFAULT_TEXTS[0]!), confidence: 0.5 },
    ],
    [
      "not_found with resultType",
      { ...makeNotFoundResult(DEFAULT_TEXTS[0]!), resultType: "city" },
    ],
  ])(
    "rejects ambiguous no-match entry (%s) as a failed read",
    async (_label, ambiguousMiss) => {
      const harness = createFakePollHarness({
        batch: { retryUsed: true },
        readBatch: async () => {
          return [ambiguousMiss, makeFoundResult(DEFAULT_TEXTS[1]!)];
        },
      });

      const outcome = await harness.run();

      expect(outcome).toEqual({
        kind: "failed",
        reason: "provider_unavailable",
      });
      expect(harness.readBatch).toHaveBeenCalledTimes(1);
      expect(harness.claimReadRetry).toHaveBeenCalledTimes(1);
    },
  );
});
