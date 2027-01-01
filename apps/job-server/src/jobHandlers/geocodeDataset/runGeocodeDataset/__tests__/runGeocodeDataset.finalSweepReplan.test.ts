/**
 * Unit tests for `runGeocodeDataset` final-sweep cached-write re-evaluation,
 * allowance-exhausted cached persistence, replan-bound enforcement, and
 * false-progress cancellation before final-sweep upserts.
 */
import {
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

const SHARED_REGION_TEXT = "Shared Region";

function _makeManualRow(addressKey: string) {
  return {
    addressKey,
    status: "found" as const,
    source: "manual" as const,
    latitude: -12.01,
    longitude: -77.01,
    label: `Manual ${addressKey}`,
  };
}

function _makeSharedLevel2Chains(count: number) {
  return Array.from({ length: count }, (_unused, index) => {
    return makeChain({
      addressKey: `k${index}`,
      levels: [{ level: 2, text: SHARED_REGION_TEXT }],
    });
  });
}

describe("runGeocodeDataset final-sweep cached-write replanning", () => {
  it("persists all four shared level-2 chains across mid-upsert manual clears with one lookup", async () => {
    let upsertCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSharedLevel2Chains(4),
      initialAddresses: ["k1", "k2", "k3"].map(_makeManualRow),
      resultsByText: new Map([
        [SHARED_REGION_TEXT, makeFoundLookup(SHARED_REGION_TEXT)],
      ]),
      storeHooks: {
        onUpsert: () => {
          upsertCalls += 1;
          if (upsertCalls <= 3) {
            harness.ledger.addressesByKey.delete(`k${upsertCalls}`);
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
        lookupCount: 1,
        remainingCount: 0,
      },
    });
    expect(harness.progressReports.at(-1)).toEqual({ current: 4, total: 4 });
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.fakeProvider.readBatchIds).toHaveLength(1);
    expect(harness.ledger.usageCharges).toBe(1);
  });

  it("persists cached level-2 chains cleared during final sweep when allowance blocked level 0", async () => {
    let level2UpsertCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: [
        makeChain({
          addressKey: "k0",
          levels: [
            { level: 0, text: "Miss Addr 0" },
            { level: 2, text: SHARED_REGION_TEXT },
          ],
        }),
        makeChain({
          addressKey: "k-blocked",
          levels: [{ level: 0, text: "Blocked Addr 0" }],
        }),
        makeChain({
          addressKey: "k1",
          levels: [{ level: 2, text: SHARED_REGION_TEXT }],
        }),
        makeChain({
          addressKey: "k2",
          levels: [{ level: 2, text: SHARED_REGION_TEXT }],
        }),
        makeChain({
          addressKey: "k3",
          levels: [{ level: 2, text: SHARED_REGION_TEXT }],
        }),
      ],
      monthlyAllowance: 1,
      initialAddresses: ["k1", "k2", "k3"].map(_makeManualRow),
      resultsByText: new Map<string, GeocodeLookupResult>([
        ["Miss Addr 0", makeMissLookup("Miss Addr 0")],
        [SHARED_REGION_TEXT, makeFoundLookup(SHARED_REGION_TEXT)],
      ]),
      storeHooks: {
        onUpsert: () => {
          level2UpsertCalls += 1;
          if (level2UpsertCalls <= 3) {
            harness.ledger.addressesByKey.delete(`k${level2UpsertCalls}`);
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
        lookupCount: 2,
        remainingCount: 1,
        stoppedReason: "allowance_reached",
      },
    });
    expect(
      harness.fakeProvider.submittedBatches.map((batch) => {
        return batch.texts;
      }),
    ).toEqual([["Miss Addr 0"], [SHARED_REGION_TEXT]]);
    expect(harness.ledger.addressesByKey.has("k-blocked")).toBe(false);
    expect(
      ["k0", "k1", "k2", "k3"].every((key) => {
        return harness.ledger.addressesByKey.has(key);
      }),
    ).toBe(true);
  });

  it("rejects with sanitized rpc_failed when cached-write churn exceeds the replan bound", async () => {
    let upsertCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSharedLevel2Chains(6),
      initialAddresses: ["k1", "k2", "k3", "k4", "k5"].map(_makeManualRow),
      resultsByText: new Map([
        [SHARED_REGION_TEXT, makeFoundLookup(SHARED_REGION_TEXT)],
      ]),
      storeHooks: {
        onUpsert: () => {
          upsertCalls += 1;
          if (upsertCalls <= 5) {
            harness.ledger.addressesByKey.delete(`k${upsertCalls}`);
          }
          return undefined;
        },
      },
    });

    await expect(harness.run()).rejects.toMatchObject({
      name: "GeocodeStoreError",
      code: "rpc_failed",
    });
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(upsertCalls).toBe(5);
  });

  it("returns cancelled with zero extra upsert when reportProgress returns false before a final-sweep upsert", async () => {
    let upsertCalls = 0;
    let shouldFailNextProgress = false;
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSharedLevel2Chains(4),
      initialAddresses: ["k1", "k2", "k3"].map(_makeManualRow),
      resultsByText: new Map([
        [SHARED_REGION_TEXT, makeFoundLookup(SHARED_REGION_TEXT)],
      ]),
      storeHooks: {
        onUpsert: () => {
          upsertCalls += 1;
          if (upsertCalls <= 3) {
            harness.ledger.addressesByKey.delete(`k${upsertCalls}`);
          }
          return undefined;
        },
      },
      reportProgress: async (progress) => {
        harness.progressReports.push({ ...progress });
        if (shouldFailNextProgress) {
          return false;
        }
        if (upsertCalls === 3) {
          shouldFailNextProgress = true;
        }
        return true;
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ status: "cancelled" });
    expect(upsertCalls).toBe(3);
    expect(harness.ledger.addressesByKey.has("k3")).toBe(false);
  });
});
