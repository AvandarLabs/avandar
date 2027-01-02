/**
 * Unit tests for `runGeocodeDataset` authoritative partial counts on stale
 * termination across mid-run language-only saves, country changes, initial
 * stale restarts, and lost ownership during stale refresh.
 */
import {
  BASE_TIME_MS,
  CLAIM_ID_B,
  createRunGeocodeDatasetHarness,
  makeChain,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

const DEADLINE_AT = new Date(BASE_TIME_MS + 30 * 60_000).toISOString();

function _makeSharedMissChains(count: number) {
  return Array.from({ length: count }, (_unused, idx) => {
    return makeChain({
      addressKey: `shared-miss-${idx}`,
      levels: [{ level: 0, text: "Unmatched Street 99" }],
    });
  });
}

describe("runGeocodeDataset stale termination authoritative counts", () => {
  it("reports retained 1,000 committed rows after a language-only change before chunk 2", async () => {
    let upsertCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSharedMissChains(1_001),
      resultsByText: new Map<string, GeocodeLookupResult>([
        ["Unmatched Street 99", makeMissLookup("Unmatched Street 99")],
      ]),
      storeHooks: {
        onUpsert: () => {
          upsertCalls += 1;
          if (upsertCalls === 2) {
            harness.ledger.isStale = true;
          }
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
        notFoundCount: 1_000,
        lookupCount: 1,
        remainingCount: 1,
      },
    });
    expect(harness.ledger.addressesByKey.size).toBe(1_000);
  });

  it("reports zeroed row counts after a country change clears committed rows before chunk 2", async () => {
    let upsertCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSharedMissChains(1_001),
      resultsByText: new Map<string, GeocodeLookupResult>([
        ["Unmatched Street 99", makeMissLookup("Unmatched Street 99")],
      ]),
      storeHooks: {
        onUpsert: () => {
          upsertCalls += 1;
          if (upsertCalls === 2) {
            harness.ledger.addressesByKey.clear();
            harness.ledger.isStale = true;
          }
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
        remainingCount: 1_001,
      },
    });
    expect(harness.ledger.addressesByKey.size).toBe(0);
  });

  it("reports prior retained rows and accepted lookups on initial stale restart", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: [
        makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
        makeChain({ addressKey: "k2", levels: [{ level: 0, text: "Addr 2" }] }),
      ],
      initialAddresses: [
        {
          addressKey: "k1",
          status: "found",
          source: "provider",
          latitude: -12.04,
          longitude: -77.04,
          label: "Lima",
        },
      ],
      initialSubmissions: [
        {
          submissionId: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
          sequenceNo: 0,
          level: 0,
          textRefs: [0, 1],
          lookupCount: 2,
          firstCount: 2,
          status: "accepted",
          providerBatchId: "batch_prior_2",
          deadlineAt: DEADLINE_AT,
          retryUsed: false,
        },
      ],
    });
    harness.ledger.isStale = true;

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_settings_changed",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 2,
        remainingCount: 1,
      },
    });
    expect(harness.fakeProvider.postAttempts).toEqual([]);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("returns cancelled without finishing when ownership is lost during stale count refresh", async () => {
    let upsertCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSharedMissChains(1_001),
      resultsByText: new Map<string, GeocodeLookupResult>([
        ["Unmatched Street 99", makeMissLookup("Unmatched Street 99")],
      ]),
      storeHooks: {
        onUpsert: () => {
          upsertCalls += 1;
          if (upsertCalls === 2) {
            harness.ledger.isStale = true;
          }
          return undefined;
        },
        onInspect: () => {
          if (harness.ledger.isStale) {
            harness.ledger.activeClaimId = CLAIM_ID_B;
          }
          return undefined;
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({ status: "cancelled" });
  });
});
