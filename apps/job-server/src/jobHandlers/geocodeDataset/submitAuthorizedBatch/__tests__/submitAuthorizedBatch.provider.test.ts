/**
 * Unit tests pairing `submitAuthorizedBatch` with the real
 * `createGeoapifyBatchProvider` adapter, verifying that an observer-owned
 * abort signal lets late HTTP 202 acceptances reconcile once within the 5 s
 * grace window and aborts the provider fetch when grace expires.
 */
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { submitAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/submitAuthorizedBatch/submitAuthorizedBatch";
import { UNRESPONSIVE_HANDLER_GRACE_MS } from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  GeocodeReceiptSink,
  GeocodeSettlementOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const SUBMISSION_ID = "11111111-1111-4111-8111-111111111111";
const DEADLINE_AT = "2026-12-29T05:30:00.000Z";
const BASE_URL = "https://api.geoapify.test";

function _makeReceiptSink(): ReturnType<typeof vi.fn<GeocodeReceiptSink>> {
  return vi.fn<GeocodeReceiptSink>(
    async ({ batchId, verdict }): Promise<GeocodeSettlementOutcome> => {
      if (verdict === "accepted" && batchId !== undefined) {
        return {
          kind: "accepted",
          batchId,
          deadlineAt: DEADLINE_AT,
          lookupCount: 1,
        };
      }
      return { kind: "refused" };
    },
  );
}

describe("submitAuthorizedBatch with createGeoapifyBatchProvider", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("captures a 202 acceptance arriving after caller abort within 5 s grace and reconciles once", async () => {
    const callerController = new AbortController();
    const pendingFetch = Promise.withResolvers<Response>();
    let observedFetchSignal: AbortSignal | undefined;
    const fetchFn: typeof fetch = (_input, init) => {
      observedFetchSignal = init?.signal ?? undefined;
      return pendingFetch.promise;
    };
    const provider = createGeoapifyBatchProvider({
      apiKey: "test-api-key",
      baseUrl: BASE_URL,
      fetchFn,
    });
    const receiptSink = _makeReceiptSink();

    const callerPromise = submitAuthorizedBatch({
      submissionId: SUBMISSION_ID,
      request: {
        texts: ["Av. Larco 123, Lima"],
        countryCode: "pe",
        language: "es",
        signal: callerController.signal,
      },
      provider,
      receiptSink,
    });

    callerController.abort();
    await expect(callerPromise).rejects.toMatchObject({
      name: "GeocodeBatchProviderError",
      code: "geoapify_aborted",
      classification: "ambiguous",
    });

    // Observer keeps the provider fetch alive through the 5 s grace window.
    expect(observedFetchSignal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(observedFetchSignal?.aborted).toBe(false);

    pendingFetch.resolve(
      new Response(JSON.stringify({ id: "batch_geo_late_202" }), {
        status: 202,
        headers: { "content-type": "application/json" },
      }),
    );
    await vi.advanceTimersByTimeAsync(0);

    expect(receiptSink).toHaveBeenCalledTimes(1);
    expect(receiptSink).toHaveBeenCalledWith({
      submissionId: SUBMISSION_ID,
      verdict: "accepted",
      batchId: "batch_geo_late_202",
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aborts the observer provider fetch signal when 5 s grace expires and ignores late responses", async () => {
    const callerController = new AbortController();
    const pendingFetch = Promise.withResolvers<Response>();
    let observedFetchSignal: AbortSignal | undefined;
    const fetchFn: typeof fetch = (_input, init) => {
      observedFetchSignal = init?.signal ?? undefined;
      return pendingFetch.promise;
    };
    const provider = createGeoapifyBatchProvider({
      apiKey: "test-api-key",
      baseUrl: BASE_URL,
      fetchFn,
    });
    const receiptSink = _makeReceiptSink();

    const callerPromise = submitAuthorizedBatch({
      submissionId: SUBMISSION_ID,
      request: {
        texts: ["Av. Larco 123, Lima"],
        countryCode: "pe",
        language: "es",
        signal: callerController.signal,
      },
      provider,
      receiptSink,
    });

    callerController.abort();
    await expect(callerPromise).rejects.toMatchObject({
      classification: "ambiguous",
    });
    expect(observedFetchSignal?.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_HANDLER_GRACE_MS);
    expect(observedFetchSignal?.aborted).toBe(true);

    pendingFetch.resolve(
      new Response(JSON.stringify({ id: "batch_geo_too_late" }), {
        status: 202,
        headers: { "content-type": "application/json" },
      }),
    );
    await vi.advanceTimersByTimeAsync(0);

    expect(receiptSink).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
