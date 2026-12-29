/**
 * Unit tests for independent receipt reconciliation during live
 * `runGeocodeDataset` dispatches, covering settle/inspect transport outages,
 * transient receipt-sink failures, malformed batch tokens, and ambiguous
 * post-dispatch errors.
 */
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import {
  collectUnhandledRejections,
  createRunGeocodeDatasetHarness,
  makeChain,
  makeFoundLookup,
} from "@job-server/jobHandlers/geocodeDataset/runGeocodeDataset/__tests__/runGeocodeDataset.fixtures";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { describe, expect, it } from "vitest";
import type {
  GeocodeReceiptSink,
  GeocodeSettlementOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

function _waitForEventLoopTurn(): Promise<void> {
  return new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

function _makeSingleChain() {
  return [
    makeChain({ addressKey: "k1", levels: [{ level: 0, text: "Addr 1" }] }),
  ];
}

function _installDeferredReceiptSink(
  harness: ReturnType<typeof createRunGeocodeDatasetHarness>,
): {
  deferred: PromiseWithResolvers<GeocodeSettlementOutcome>;
  settleViaLedger: () => Promise<void>;
} {
  const baseReconcile = harness.ledger.reconcile;
  const deferred = Promise.withResolvers<GeocodeSettlementOutcome>();
  let capturedArgs: Parameters<GeocodeReceiptSink>[0] | undefined;
  harness.ledger.reconcile = (args) => {
    capturedArgs = args;
    return deferred.promise;
  };
  return {
    deferred,
    settleViaLedger: async () => {
      const outcome = await baseReconcile(capturedArgs!);
      deferred.resolve(outcome);
    },
  };
}

function _makeDualFailureHarness(
  onFallbackInspectFail?: () => void,
): ReturnType<typeof createRunGeocodeDatasetHarness> {
  let inspectCalls = 0;
  return createRunGeocodeDatasetHarness({
    chains: _makeSingleChain(),
    resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
    storeHooks: {
      onInspect: () => {
        inspectCalls += 1;
        if (inspectCalls >= 2) {
          onFallbackInspectFail?.();
          throw createGeocodeStoreError("timeout");
        }
        return undefined;
      },
      onSettle: () => {
        throw createGeocodeStoreError("timeout");
      },
    },
  });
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
        lookupCount: 1,
        remainingCount: 1,
      },
    });
    expect(settleCalls).toBe(2);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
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

  it("reports lookupCount 1 when deferred receiptSink resolves accepted after dual settle and inspect failure", async () => {
    const fallbackFailed = Promise.withResolvers<void>();
    const harness = _makeDualFailureHarness(() => {
      fallbackFailed.resolve();
    });
    const { settleViaLedger } = _installDeferredReceiptSink(harness);

    const runPromise = harness.run();
    await fallbackFailed.promise;
    await Promise.resolve();
    await settleViaLedger();
    const outcome = await runPromise;

    expect(outcome).toEqual({
      status: "failed",
      errorCode: "geocoding_reconciliation_required",
      result: {
        foundCount: 0,
        notFoundCount: 0,
        lookupCount: 1,
        remainingCount: 1,
      },
    });
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("reports lookupCount 0 without inventing a charge when receiptSink rejects on dual settle and inspect failure", async () => {
    const harness = _makeDualFailureHarness();
    harness.ledger.reconcile = async () => {
      throw new Error("Independent reconcile failed");
    };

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
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("reports lookupCount 1 on owned stale stop when deferred receiptSink resolves accepted after stale inspect", async () => {
    const staleInspected = Promise.withResolvers<void>();
    const harness = createRunGeocodeDatasetHarness({
      chains: _makeSingleChain(),
      resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
      storeHooks: {
        onSettle: () => {
          harness.ledger.isStale = true;
          return undefined;
        },
        onInspect: () => {
          if (harness.ledger.isStale) {
            staleInspected.resolve();
          }
          return undefined;
        },
      },
    });
    const { settleViaLedger } = _installDeferredReceiptSink(harness);

    const runPromise = harness.run();
    await staleInspected.promise;
    await Promise.resolve();
    await settleViaLedger();
    const outcome = await runPromise;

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
    expect(harness.fakeProvider.postAttempts).toHaveLength(1);
    expect(harness.fakeProvider.readBatchIds).toEqual([]);
  });

  it("returns cancelled immediately on shutdown while waiting for deferred receipt on owned stale stop", async () => {
    const rejections = await collectUnhandledRejections(async () => {
      const staleInspected = Promise.withResolvers<void>();
      const harness = createRunGeocodeDatasetHarness({
        chains: _makeSingleChain(),
        resultsByText: new Map([["Addr 1", makeFoundLookup("Addr 1")]]),
        storeHooks: {
          onSettle: () => {
            harness.ledger.isStale = true;
            return undefined;
          },
          onInspect: () => {
            if (harness.ledger.isStale) {
              staleInspected.resolve();
            }
            return undefined;
          },
        },
      });
      _installDeferredReceiptSink(harness);

      let hasSettled = false;
      const runPromise = harness.run().finally(() => {
        hasSettled = true;
      });
      await staleInspected.promise;
      await _waitForEventLoopTurn();
      expect(hasSettled).toBe(false);
      harness.shutdownController.abort();
      const outcome = await runPromise;

      expect(outcome).toEqual({ status: "cancelled" });
    });

    expect(rejections).toEqual([]);
  });

  it("returns cancelled immediately on shutdown while waiting for deferred receipt on reconciliation stop", async () => {
    const rejections = await collectUnhandledRejections(async () => {
      const fallbackFailed = Promise.withResolvers<void>();
      const harness = _makeDualFailureHarness(() => {
        fallbackFailed.resolve();
      });
      _installDeferredReceiptSink(harness);

      let hasSettled = false;
      const runPromise = harness.run().finally(() => {
        hasSettled = true;
      });
      await fallbackFailed.promise;
      await _waitForEventLoopTurn();
      expect(hasSettled).toBe(false);
      harness.shutdownController.abort();
      const outcome = await runPromise;

      expect(outcome).toEqual({ status: "cancelled" });
    });

    expect(rejections).toEqual([]);
  });
});
