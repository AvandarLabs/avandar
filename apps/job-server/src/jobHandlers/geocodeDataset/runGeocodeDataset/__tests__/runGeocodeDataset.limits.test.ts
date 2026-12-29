/**
 * Unit tests for `runGeocodeDataset` monthly and daily quota limits, unread
 * paid results, certified refusals, missing provider handling, and stale
 * binding checks.
 */
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

describe("runGeocodeDataset limits, refusals, missing provider, and stale checks", () => {
  it("retains blocked first lookups on monthly allowance stop while finishing eligible pure fallback", async () => {
    const chains = [
      makeChain({
        addressKey: "k-started",
        levels: [
          { level: 0, text: "Addr 0" },
          { level: 1, text: "Fallback Dist 0" },
        ],
      }),
      makeChain({
        addressKey: "k-blocked",
        levels: [
          { level: 0, text: "Addr 1" },
          { level: 1, text: "Blocked Dist 1" },
        ],
      }),
    ];
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Addr 0", makeMissLookup("Addr 0")],
      ["Fallback Dist 0", makeFoundLookup("Fallback Dist 0")],
    ]);
    const harness = createRunGeocodeDatasetHarness({
      chains,
      resultsByText,
      monthlyAllowance: 1,
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 1,
        stoppedReason: "allowance_reached",
      },
    });
    expect(harness.ledger.addressesByKey.has("k-blocked")).toBe(false);
    expect(harness.ledger.addressesByKey.get("k-started")?.status).toBe(
      "found",
    );
  });

  it("defers a mixed first+fallback text under zero monthly room while completing unrelated pure fallback", async () => {
    const chains = [
      makeChain({
        addressKey: "k-mixed-fallback",
        levels: [
          { level: 0, text: "Start A" },
          { level: 1, text: "Mixed District" },
        ],
      }),
      makeChain({
        addressKey: "k-mixed-first",
        levels: [{ level: 1, text: "Mixed District" }],
      }),
      makeChain({
        addressKey: "k-pure-fallback",
        levels: [
          { level: 0, text: "Start B" },
          { level: 1, text: "Pure District" },
        ],
      }),
    ];
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Start A", makeMissLookup("Start A")],
      ["Start B", makeMissLookup("Start B")],
      ["Pure District", makeFoundLookup("Pure District")],
    ]);
    const harness = createRunGeocodeDatasetHarness({
      chains,
      resultsByText,
      monthlyAllowance: 2,
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 3,
        remainingCount: 2,
        stoppedReason: "allowance_reached",
      },
    });
    expect(harness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Start A", "Start B"] },
      { batchId: "batch_2", texts: ["Pure District"] },
    ]);
  });

  it("fails with daily_capacity_reached and confirmed partial counts when daily room runs out", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Addr 1", makeFoundLookup("Addr 1")],
      ["Addr 2", makeFoundLookup("Addr 2")],
    ]);
    const harness = createRunGeocodeDatasetHarness({
      chains,
      resultsByText,
      dailyLookupCeiling: 1,
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "daily_capacity_reached",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 1,
      },
    });
  });

  it("counts unread paid lookups in lookupCount when read retries are exhausted", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      providerOverrides: {
        readBatch: async () => {
          throw createGeocodeBatchProviderError({
            code: "geoapify_network_error",
            classification: "read_failed",
          });
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "provider_unavailable",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 2,
      },
    });
    expect(harness.ledger.usageCharges).toBe(2);
  });

  it("settles certified refusal with zero usage charge and fails with provider_unavailable", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      providerOverrides: {
        submitBatch: async () => {
          throw createGeocodeBatchProviderError({
            code: "geoapify_refused",
            classification: "refused",
          });
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "provider_unavailable",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(harness.ledger.usageCharges).toBe(0);
    expect(harness.ledger.submissions[0]?.status).toBe("refused");
  });

  it("returns provider_unavailable with zero provider or spend calls when provider is absent", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      omitProvider: true,
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "provider_unavailable",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(harness.ledger.usageCharges).toBe(0);
    expect(harness.ledger.submissions).toEqual([]);
    expect(harness.fakeProvider.postAttempts).toEqual([]);
  });

  it("fails with geocoding_settings_changed when binding becomes stale mid-run without recreating rows", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
      storeHooks: {
        onUpsert: () => {
          harness.ledger.isStale = true;
          return undefined;
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_settings_changed",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 1,
      },
    });
    expect(harness.ledger.addressesByKey.size).toBe(0);
  });
});
