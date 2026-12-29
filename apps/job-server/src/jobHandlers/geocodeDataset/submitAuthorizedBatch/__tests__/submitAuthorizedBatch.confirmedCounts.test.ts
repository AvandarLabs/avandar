/**
 * Unit tests for `submitAuthorizedBatch` confirmed lookup count settlement on
 * live responses, covering receipt failures, non-accepted outcomes, batch ID
 * mismatches, and invalid batch tokens.
 */
import { submitAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/submitAuthorizedBatch/submitAuthorizedBatch";
import { describe, expect, it, vi } from "vitest";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type {
  GeocodeBatchSubmitRequest,
  GeocodeReceiptSink,
  GeocodeSettlementOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const SUBMISSION_ID = "11111111-1111-4111-8111-111111111111";
const DEADLINE_AT = "2026-12-29T05:30:00.000Z";

function _makeRequest(): GeocodeBatchSubmitRequest {
  return {
    texts: ["Av. Larco 123, Lima"],
    countryCode: "pe",
    language: "es",
    signal: new AbortController().signal,
  };
}

function _makeProvider(batchId: string): GeocodeBatchProvider {
  return {
    submitBatch: async () => {
      return { batchId };
    },
    readBatch: async () => {
      throw new Error("submitAuthorizedBatch must never poll readBatch");
    },
  };
}

async function _collectUnhandledRejections(
  action: () => Promise<void>,
): Promise<unknown[]> {
  const captured: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    captured.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await action();
    await Promise.resolve();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
  return captured;
}

describe("submitAuthorizedBatch confirmedLookupCount", () => {
  it("resolves confirmedLookupCount to undefined when receiptSink rejects", async () => {
    const rejections = await _collectUnhandledRejections(async () => {
      const receiptSink = vi.fn<GeocodeReceiptSink>(async () => {
        throw new Error("Transient reconcile transport failure");
      });

      const result = await submitAuthorizedBatch({
        submissionId: SUBMISSION_ID,
        request: _makeRequest(),
        provider: _makeProvider("batch_live_reject"),
        receiptSink,
      });

      expect(result.batchId).toBe("batch_live_reject");
      expect(result.confirmedLookupCount).toBeInstanceOf(Promise);
      await expect(result.confirmedLookupCount).resolves.toBeUndefined();
    });

    expect(rejections).toEqual([]);
  });

  it("resolves confirmedLookupCount to undefined when receiptSink throws synchronously", async () => {
    const rejections = await _collectUnhandledRejections(async () => {
      const receiptSink = vi.fn<GeocodeReceiptSink>(() => {
        throw new Error("Synchronous receiptSink failure");
      });

      const result = await submitAuthorizedBatch({
        submissionId: SUBMISSION_ID,
        request: _makeRequest(),
        provider: _makeProvider("batch_live_sync_throw"),
        receiptSink,
      });

      expect(result.batchId).toBe("batch_live_sync_throw");
      expect(result.confirmedLookupCount).toBeInstanceOf(Promise);
      await expect(result.confirmedLookupCount).resolves.toBeUndefined();
    });

    expect(rejections).toEqual([]);
  });

  it.each<[string, GeocodeSettlementOutcome]>([
    [
      "geocoding_reconciliation_required outcome",
      { kind: "geocoding_reconciliation_required" },
    ],
    [
      "mismatched batchId",
      {
        kind: "accepted",
        batchId: "batch_other",
        deadlineAt: DEADLINE_AT,
        lookupCount: 1,
      },
    ],
    [
      "non-positive lookupCount",
      {
        kind: "accepted",
        batchId: "batch_live_001",
        deadlineAt: DEADLINE_AT,
        lookupCount: 0,
      },
    ],
  ])(
    "resolves confirmedLookupCount to undefined on %s",
    async (_label, outcome) => {
      const receiptSink = vi.fn<GeocodeReceiptSink>(async () => {
        return outcome;
      });

      const result = await submitAuthorizedBatch({
        submissionId: SUBMISSION_ID,
        request: _makeRequest(),
        provider: _makeProvider("batch_live_001"),
        receiptSink,
      });

      expect(result.batchId).toBe("batch_live_001");
      await expect(result.confirmedLookupCount).resolves.toBeUndefined();
    },
  );

  it("omits confirmedLookupCount when provider returns an invalid batchId", async () => {
    const receiptSink = vi.fn<GeocodeReceiptSink>(async () => {
      return {
        kind: "accepted",
        batchId: "ftp:bad",
        deadlineAt: DEADLINE_AT,
        lookupCount: 1,
      };
    });

    const result = await submitAuthorizedBatch({
      submissionId: SUBMISSION_ID,
      request: _makeRequest(),
      provider: _makeProvider("ftp:bad"),
      receiptSink,
    });

    expect(result).toEqual({ batchId: "ftp:bad" });
    expect("confirmedLookupCount" in result).toBe(false);
    expect(receiptSink).not.toHaveBeenCalled();
  });
});
