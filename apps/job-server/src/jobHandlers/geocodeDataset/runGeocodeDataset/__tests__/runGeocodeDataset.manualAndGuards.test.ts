/**
 * Unit tests for `runGeocodeDataset` reuse of covered rows, manual correction
 * precedence across both write orders, and pre-work payload and store guards.
 */
import {
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

describe("runGeocodeDataset covered reuse, manual precedence, and pre-work guards", () => {
  it("completes an all-covered job with zero provider calls and counts existing rows", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
      makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
    ];
    const harness = createRunGeocodeDatasetHarness({
      chains,
      initialAddresses: [
        {
          addressKey: "k1",
          status: "found",
          source: "manual",
          latitude: -12.1,
          longitude: -77.0,
          label: "Manual Pin",
        },
        {
          addressKey: "k2",
          status: "not_found",
          source: "provider",
        },
      ],
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 1,
        lookupCount: 0,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("preserves manual corrections before run, racing before upsert, and replacing a prior provider write", async () => {
    const chains = [
      makeChain({
        addressKey: "k-pre-manual",
        levels: [{ level: 0, text: "Pre Manual Addr" }],
      }),
      makeChain({
        addressKey: "k-race-manual",
        levels: [{ level: 0, text: "Race Manual Addr" }],
      }),
      makeChain({
        addressKey: "k-provider-then-manual",
        levels: [{ level: 0, text: "Provider Miss Addr" }],
      }),
      makeChain({
        addressKey: "k-fallback",
        levels: [
          { level: 0, text: "Fallback Miss 0" },
          { level: 1, text: "Fallback Area 1" },
        ],
      }),
    ];
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Race Manual Addr", makeMissLookup("Race Manual Addr")],
      ["Provider Miss Addr", makeMissLookup("Provider Miss Addr")],
      ["Fallback Miss 0", makeMissLookup("Fallback Miss 0")],
      ["Fallback Area 1", makeFoundLookup("Fallback Area 1")],
    ]);
    let upsertCall = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains,
      resultsByText,
      initialAddresses: [
        {
          addressKey: "k-pre-manual",
          status: "found",
          source: "manual",
          latitude: -12.01,
          longitude: -77.01,
          label: "Initial Manual",
        },
      ],
      storeHooks: {
        onUpsert: () => {
          upsertCall += 1;
          if (upsertCall === 1) {
            harness.ledger.setManualLocation({
              addressKey: "k-race-manual",
              status: "found",
              latitude: -12.02,
              longitude: -77.02,
              label: "Concurrent Manual",
            });
          } else if (upsertCall === 2) {
            // Provider wrote `not_found` at level 0; manual replaces it before
            // level 1 finishes.
            harness.ledger.setManualLocation({
              addressKey: "k-provider-then-manual",
              status: "found",
              latitude: -12.03,
              longitude: -77.03,
              label: "Post-Provider Manual",
            });
          }
          return undefined;
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 4,
        notFoundCount: 0,
        lookupCount: 4,
        remainingCount: 0,
      },
    });
    expect(harness.ledger.addressesByKey.get("k-pre-manual")?.label).toBe(
      "Initial Manual",
    );
    expect(harness.ledger.addressesByKey.get("k-race-manual")).toMatchObject({
      source: "manual",
      status: "found",
      label: "Concurrent Manual",
    });
    expect(
      harness.ledger.addressesByKey.get("k-provider-then-manual"),
    ).toMatchObject({
      source: "manual",
      status: "found",
      label: "Post-Provider Manual",
    });
  });

  it("fails with invalid_payload on dataset or workspace mismatch and fails safely without geocodeStore", async () => {
    const chains = [
      makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
    ];
    const mismatchHarness = createRunGeocodeDatasetHarness({
      chains,
      payloadOverrides: {
        datasetId: "99999999-9999-4999-8999-999999999999",
      },
    });
    const noStoreHarness = createRunGeocodeDatasetHarness({
      chains,
      omitStore: true,
    });

    await expect(mismatchHarness.run()).resolves.toEqual({
      status: "failed",
      errorCode: "invalid_payload",
    });
    expect(mismatchHarness.ledger.events).toEqual([]);
    expect(mismatchHarness.fakeProvider.postAttempts).toEqual([]);

    await expect(noStoreHarness.run()).resolves.toEqual({
      status: "failed",
      errorCode: "geocoding_store_unavailable",
    });
    expect(noStoreHarness.fakeProvider.postAttempts).toEqual([]);
  });
});
