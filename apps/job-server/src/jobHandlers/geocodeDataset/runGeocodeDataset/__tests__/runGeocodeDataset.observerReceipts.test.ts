/**
 * Unit tests for independent receipt reconciliation during live
 * `runGeocodeDataset` dispatches, covering settle/inspect transport outages,
 * transient receipt-sink failures, malformed batch tokens, and ambiguous
 * post-dispatch errors.
 */
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { describe, expect, it } from "vitest";

function _makeSingleChain() {
  return [
    makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
  ];
}

describe("runGeocodeDataset independent receipt observer reconciliation", () => {
  it("commits accepted with 1 charge when both live settle calls and fallback inspect fail", async () => {
    let inspectCalls = 0;
    let settleCalls = 0;
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSingleChain(),
      resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
      storeHooks: {
        onInspect: () => {
          inspectCalls += 1;
          if (inspectCalls >= 2) {
            throw createGeocodeStoreError("timeout");
          }
          return undefined;
        },
        onSettle: () => {
          settleCalls += 1;
          throw createGeocodeStoreError("timeout");
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(settleCalls).toBe(2);
    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.submissions[0]?.providerBatchId).toBe("batch_1");
    expect(harness.ledger.usageCharges).toBe(1);
    expect(harness.ledger.reconcileEvents).toEqual([
      {
        submissionId: harness.ledger.submissions[0]!.submissionId,
        verdict: "accepted",
        batchId: "batch_1",
      },
    ]);
  });

  it("falls back to live store.settle and succeeds with 1 charge when receiptSink throws transiently", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSingleChain(),
      resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
    });
    let sinkCalls = 0;
    harness.ledger.reconcile = async () => {
      sinkCalls += 1;
      throw new Error("Transient reconcile outage");
    };

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "succeeded",
      result: {
        foundCount: 1,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 0,
      },
    });
    expect(sinkCalls).toBe(1);
    expect(harness.ledger.submissions[0]?.status).toBe("accepted");
    expect(harness.ledger.usageCharges).toBe(1);
  });

  it("skips receiptSink and marks ambiguous with zero charges when provider returns an invalid batchId", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSingleChain(),
      providerOverrides: {
        submitBatch: async () => {
          return { batchId: "ftp:bad" };
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(harness.ledger.reconcileEvents).toEqual([]);
    expect(harness.ledger.submissions[0]?.status).toBe("ambiguous");
    expect(harness.ledger.usageCharges).toBe(0);
  });

  it("skips receiptSink, preserves ambiguous hold, and prevents replay on uncertain provider reply", async () => {
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSingleChain(),
      providerOverrides: {
        submitBatch: async () => {
          throw createGeocodeBatchProviderError({
            code: "geoapify_ambiguous",
            classification: "ambiguous",
          });
        },
      },
    });

    const outcome = await harness.run();

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 0,
        remainingCount: 1,
      },
    });
    expect(harness.ledger.reconcileEvents).toEqual([]);
    expect(harness.ledger.submissions[0]?.status).toBe("ambiguous");
    expect(harness.ledger.usageCharges).toBe(0);
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
  });
});
