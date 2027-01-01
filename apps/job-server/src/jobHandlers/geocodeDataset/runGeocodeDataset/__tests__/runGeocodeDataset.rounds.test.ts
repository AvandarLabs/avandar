/**
 * Unit tests for `runGeocodeDataset` round ordering, sparse starts,
 * deduplication, batch sizing, and write chunking.
 */
import {
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
  makeMissLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { describe, expect, it } from "vitest";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";

describe("runGeocodeDataset rounds, deduplication, and chunking", () => {
  it("runs levels 0 -> 1 -> 2 and returns exact counts for match, fallback match, and single-level miss", async () => {
    const chains = [
      makeChain({
        addressKey: "key-full",
        levels: [
          { level: 0, text: "Av. Larco 100, Lima" },
          { level: 1, text: "Miraflores, Lima" },
        ],
      }),
      makeChain({
        addressKey: "key-area",
        levels: [
          { level: 0, text: "Calle Desconocida 55, Lima" },
          { level: 1, text: "San Isidro, Lima" },
          { level: 2, text: "Lima" },
        ],
      }),
      makeChain({
        addressKey: "key-miss",
        levels: [{ level: 0, text: "Sin Resultado 999" }],
      }),
    ];
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Av. Larco 100, Lima", makeFoundLookup("Av. Larco 100, Lima")],
      [
        "Calle Desconocida 55, Lima",
        makeMissLookup("Calle Desconocida 55, Lima"),
      ],
      ["Sin Resultado 999", makeMissLookup("Sin Resultado 999")],
      [
        "San Isidro, Lima",
        makeFoundLookup("San Isidro, Lima", {
          confidence: 0.2,
          resultType: "district",
        }),
      ],
    ]);
    const harness = createRunGeocodeDatasetHarness({ chains, resultsByText });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 2,
        notFoundCount: 1,
        lookupCount: 4,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.submittedBatches).toEqual([
      {
        batchId: "batch_1",
        texts: [
          "Av. Larco 100, Lima",
          "Calle Desconocida 55, Lima",
          "Sin Resultado 999",
        ],
      },
      { batchId: "batch_2", texts: ["San Isidro, Lima"] },
    ]);
    expect(harness.ledger.addressesByKey.get("key-full")?.status).toBe("found");
    expect(harness.ledger.addressesByKey.get("key-area")?.status).toBe("found");
    expect(harness.ledger.addressesByKey.get("key-miss")?.status).toBe(
      "not_found",
    );
  });

  it("executes sparse starts at their exact levels and finishes level 2 fallback last", async () => {
    const chains = [
      makeChain({
        addressKey: "k-full",
        levels: [
          { level: 0, text: "Addr 0" },
          { level: 1, text: "Dist 1" },
          { level: 2, text: "Region 2" },
        ],
      }),
      makeChain({
        addressKey: "k-sparse-1",
        levels: [
          { level: 1, text: "Sparse Dist 1" },
          { level: 2, text: "Sparse Region 2" },
        ],
      }),
      makeChain({
        addressKey: "k-sparse-2",
        levels: [{ level: 2, text: "Only Region 2" }],
      }),
    ];
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Addr 0", makeMissLookup("Addr 0")],
      ["Dist 1", makeMissLookup("Dist 1")],
      ["Sparse Dist 1", makeFoundLookup("Sparse Dist 1")],
      ["Region 2", makeFoundLookup("Region 2")],
      ["Only Region 2", makeFoundLookup("Only Region 2")],
    ]);
    const harness = createRunGeocodeDatasetHarness({ chains, resultsByText });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 3,
        notFoundCount: 0,
        lookupCount: 5,
        remainingCount: 0,
      },
    });
    expect(
      harness.fakeProvider.submittedBatches.map((batch) => {
        return batch.texts;
      }),
    ).toEqual([
      ["Addr 0"],
      ["Sparse Dist 1", "Dist 1"],
      ["Only Region 2", "Region 2"],
    ]);
  });

  it("deduplicates a shared district across two keys and charges a shared first/fallback text once", async () => {
    const chains = [
      makeChain({
        addressKey: "k-a",
        levels: [
          { level: 0, text: "Addr A" },
          { level: 1, text: "Shared District" },
        ],
      }),
      makeChain({
        addressKey: "k-b",
        levels: [
          { level: 0, text: "Addr B" },
          { level: 1, text: "Shared District" },
        ],
      }),
      makeChain({
        addressKey: "k-c",
        levels: [{ level: 1, text: "Shared District" }],
      }),
    ];
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Addr A", makeMissLookup("Addr A")],
      ["Addr B", makeMissLookup("Addr B")],
      ["Shared District", makeFoundLookup("Shared District")],
    ]);
    const harness = createRunGeocodeDatasetHarness({ chains, resultsByText });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 3,
        notFoundCount: 0,
        lookupCount: 3,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Addr A", "Addr B"] },
      { batchId: "batch_2", texts: ["Shared District"] },
    ]);
    expect(harness.ledger.submissions[1]?.firstCount).toBe(1);
    expect(harness.ledger.submissions[1]?.lookupCount).toBe(1);
  });

  it("splits 1,001 distinct texts into 1,000 + 1 batches sequentially", async () => {
    const chains = Array.from({ length: 1_001 }, (_unused, idx) => {
      return makeChain({
        addressKey: `key-${idx}`,
        levels: [{ level: 0, text: `Address ${idx}` }],
      });
    });
    const resultsByText = new Map<string, GeocodeLookupResult>(
      chains.map((chain) => {
        const text = chain.levels[0]!.text;
        return [text, makeFoundLookup(text)];
      }),
    );
    const harness = createRunGeocodeDatasetHarness({
      chains,
      resultsByText,
      dailyLookupCeiling: 5_000,
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1_001,
        notFoundCount: 0,
        lookupCount: 1_001,
        remainingCount: 0,
      },
    });
    expect(
      harness.fakeProvider.submittedBatches.map((batch) => {
        return batch.texts.length;
      }),
    ).toEqual([1_000, 1]);
    expect(harness.ledger.upsertChunkSizes).toEqual([1_000, 1]);
  });

  it("chunks more than 1,000 resolved writes produced by one shared text into chunks of at most 1,000", async () => {
    const chains = Array.from({ length: 1_005 }, (_unused, idx) => {
      return makeChain({
        addressKey: `shared-key-${idx}`,
        levels: [{ level: 0, text: "Plaza Mayor, Lima" }],
      });
    });
    const resultsByText = new Map<string, GeocodeLookupResult>([
      ["Plaza Mayor, Lima", makeFoundLookup("Plaza Mayor, Lima")],
    ]);
    const harness = createRunGeocodeDatasetHarness({ chains, resultsByText });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1_005,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 0,
      },
    });
    expect(harness.fakeProvider.submittedBatches).toEqual([
      { batchId: "batch_1", texts: ["Plaza Mayor, Lima"] },
    ]);
    expect(harness.ledger.upsertChunkSizes).toEqual([1_000, 5]);
  });
});
