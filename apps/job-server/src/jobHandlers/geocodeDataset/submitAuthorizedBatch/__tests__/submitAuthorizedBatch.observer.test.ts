/**
 * Unit tests for `submitAuthorizedBatch`, verifying live dispatch behavior,
 * bounded post-abort receipt observation, certified refusal reconciliation,
 * grace expiry detachment, and zero unhandled rejections.
 */
import { createGeocodeBatchProviderError } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { submitAuthorizedBatch } from "@job-server/jobHandlers/geocodeDataset/submitAuthorizedBatch/submitAuthorizedBatch";
import { UNRESPONSIVE_HANDLER_GRACE_MS } from "@job-server/workLoop/workLoop.constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GeocodeBatchProvider } from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import type {
  GeocodeBatchSubmitRequest,
  GeocodeReceiptSink,
  GeocodeSettlementOutcome,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const SUBMISSION_ID = "11111111-1111-4111-8111-111111111111";
const DEADLINE_AT = "2026-12-29T05:30:00.000Z";

function _makeRequest(signal?: AbortSignal): GeocodeBatchSubmitRequest {
  return {
    texts: ["Av. Larco 123, Lima"],
    countryCode: "pe",
    language: "es",
    signal,
  };
}

function _makeProvider(
  submitBatch: GeocodeBatchProvider["submitBatch"],
): GeocodeBatchProvider {
  return {
    submitBatch,
    readBatch: async () => {
      throw new Error("submitAuthorizedBatch must never poll readBatch");
    },
  };
}

function _makeReceiptSink(
  implementation?: GeocodeReceiptSink,
): ReturnType<typeof vi.fn<GeocodeReceiptSink>> {
  return vi.fn<GeocodeReceiptSink>(
    implementation ??
      (async ({ batchId, verdict }): Promise<GeocodeSettlementOutcome> => {
        if (verdict === "accepted" && batchId !== undefined) {
          return {
            kind: "accepted",
            batchId,
            deadlineAt: DEADLINE_AT,
            lookupCount: 1,
          };
        }
        return { kind: "refused" };
      }),
  );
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

async function _abortPendingPost(
  options: Readonly<{
    submissionId: string;
    receiptSink: GeocodeReceiptSink;
  }>,
): Promise<PromiseWithResolvers<{ batchId: string }>> {
  const controller = new AbortController();
  const pendingPost = Promise.withResolvers<{ batchId: string }>();
  const callerPromise = submitAuthorizedBatch({
    submissionId: options.submissionId,
    request: _makeRequest(controller.signal),
    provider: _makeProvider(() => {
      return pendingPost.promise;
    }),
    receiptSink: options.receiptSink,
  });
  controller.abort();
  await expect(callerPromise).rejects.toMatchObject({
    classification: "ambiguous",
  });
  return pendingPost;
}

describe("submitAuthorizedBatch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects as not_dispatched without calling provider or receiptSink when pre-aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const submitBatch = vi.fn(async () => {
      return { batchId: "batch_should_not_run" };
    });
    const receiptSink = _makeReceiptSink();

    await expect(
      submitAuthorizedBatch({
        submissionId: SUBMISSION_ID,
        request: _makeRequest(controller.signal),
        provider: _makeProvider(submitBatch),
        receiptSink,
      }),
    ).rejects.toMatchObject({
      name: "GeocodeBatchProviderError",
      code: "geoapify_aborted",
      classification: "not_dispatched",
    });

    expect(submitBatch).not.toHaveBeenCalled();
    expect(receiptSink).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("returns batchId directly and reconciles once via receiptSink on live success", async () => {
    const controller = new AbortController();
    const receiptSink = _makeReceiptSink();
    const provider = _makeProvider(async () => {
      return { batchId: "batch_live_001" };
    });

    const result = await submitAuthorizedBatch({
      submissionId: SUBMISSION_ID,
      request: _makeRequest(controller.signal),
      provider,
      receiptSink,
    });

    expect(result.batchId).toBe("batch_live_001");
    await expect(result.confirmedLookupCount).resolves.toBe(1);
    controller.abort();
    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_HANDLER_GRACE_MS + 100);
    expect(receiptSink).toHaveBeenCalledTimes(1);
    expect(receiptSink).toHaveBeenCalledWith({
      submissionId: SUBMISSION_ID,
      verdict: "accepted",
      batchId: "batch_live_001",
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rethrows live certified refusal and reconciles refused once via receiptSink", async () => {
    const controller = new AbortController();
    const receiptSink = _makeReceiptSink();
    const refusal = createGeocodeBatchProviderError({
      code: "geoapify_refused",
      classification: "refused",
    });
    const provider = _makeProvider(async () => {
      throw refusal;
    });

    await expect(
      submitAuthorizedBatch({
        submissionId: SUBMISSION_ID,
        request: _makeRequest(controller.signal),
        provider,
        receiptSink,
      }),
    ).rejects.toBe(refusal);

    controller.abort();
    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_HANDLER_GRACE_MS + 100);
    expect(receiptSink).toHaveBeenCalledTimes(1);
    expect(receiptSink).toHaveBeenCalledWith({
      submissionId: SUBMISSION_ID,
      verdict: "refused",
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reconciles live and post-abort not_dispatched as refused once via receiptSink", async () => {
    const rejections = await _collectUnhandledRejections(async () => {
      const liveSink = _makeReceiptSink();
      const notDispatched = createGeocodeBatchProviderError({
        code: "geoapify_not_dispatched",
        classification: "not_dispatched",
      });
      await expect(
        submitAuthorizedBatch({
          submissionId: SUBMISSION_ID,
          request: _makeRequest(new AbortController().signal),
          provider: _makeProvider(async () => {
            throw notDispatched;
          }),
          receiptSink: liveSink,
        }),
      ).rejects.toBe(notDispatched);
      expect(liveSink).toHaveBeenCalledTimes(1);
      expect(liveSink).toHaveBeenCalledWith({
        submissionId: SUBMISSION_ID,
        verdict: "refused",
      });

      const postAbortSink = _makeReceiptSink();
      const pendingPost = await _abortPendingPost({
        submissionId: SUBMISSION_ID,
        receiptSink: postAbortSink,
      });
      pendingPost.reject(notDispatched);
      await Promise.resolve();
      await Promise.resolve();
      expect(postAbortSink).toHaveBeenCalledTimes(1);
      expect(postAbortSink).toHaveBeenCalledWith({
        submissionId: SUBMISSION_ID,
        verdict: "refused",
      });
      expect(vi.getTimerCount()).toBe(0);
    });

    expect(rejections).toEqual([]);
  });

  it("rejects caller immediately on abort and reconciles late acceptance once within 5s grace", async () => {
    const receiptSink = _makeReceiptSink();
    const pendingPost = await _abortPendingPost({
      submissionId: SUBMISSION_ID,
      receiptSink,
    });
    expect(receiptSink).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(UNRESPONSIVE_HANDLER_GRACE_MS - 1);
    pendingPost.resolve({ batchId: "batch_late_ok" });
    await Promise.resolve();
    await Promise.resolve();

    expect(receiptSink).toHaveBeenCalledTimes(1);
    expect(receiptSink).toHaveBeenCalledWith({
      submissionId: SUBMISSION_ID,
      verdict: "accepted",
      batchId: "batch_late_ok",
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reconciles late certified refusal once within 5s grace after abort", async () => {
    const receiptSink = _makeReceiptSink();
    const pendingPost = await _abortPendingPost({
      submissionId: SUBMISSION_ID,
      receiptSink,
    });

    await vi.advanceTimersByTimeAsync(1_000);
    pendingPost.reject(
      createGeocodeBatchProviderError({
        code: "geoapify_refused",
        classification: "refused",
      }),
    );
    await Promise.resolve();
    await Promise.resolve();

    expect(receiptSink).toHaveBeenCalledTimes(1);
    expect(receiptSink).toHaveBeenCalledWith({
      submissionId: SUBMISSION_ID,
      verdict: "refused",
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("discards late acceptance and late refusal after 5s grace with zero unhandled rejections", async () => {
    const rejections = await _collectUnhandledRejections(async () => {
      const receiptSink = _makeReceiptSink();
      const postA = await _abortPendingPost({
        submissionId: SUBMISSION_ID,
        receiptSink,
      });
      const postB = await _abortPendingPost({
        submissionId: "22222222-2222-4222-8222-222222222222",
        receiptSink,
      });

      await vi.advanceTimersByTimeAsync(UNRESPONSIVE_HANDLER_GRACE_MS + 1);
      postA.resolve({ batchId: "batch_too_late" });
      postB.reject(
        createGeocodeBatchProviderError({
          code: "geoapify_refused",
          classification: "refused",
        }),
      );
      await Promise.resolve();
      await Promise.resolve();

      expect(receiptSink).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    });

    expect(rejections).toEqual([]);
  });

  it.each([
    [
      "ambiguous",
      createGeocodeBatchProviderError({
        code: "geoapify_ambiguous",
        classification: "ambiguous",
      }),
    ],
    ["generic network error", new Error("socket hang up")],
  ])(
    "never calls receiptSink on post-abort %s and leaks zero unhandled rejections",
    async (_label, lateError) => {
      const rejections = await _collectUnhandledRejections(async () => {
        const receiptSink = _makeReceiptSink();
        const pendingPost = await _abortPendingPost({
          submissionId: SUBMISSION_ID,
          receiptSink,
        });

        pendingPost.reject(lateError);
        await Promise.resolve();
        await Promise.resolve();

        expect(receiptSink).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
      });

      expect(rejections).toEqual([]);
    },
  );

  it.each(["", "ftp:bad"])(
    "never calls receiptSink on live or post-abort invalid batchId %j",
    async (badBatchId) => {
      const rejections = await _collectUnhandledRejections(async () => {
        const liveSink = _makeReceiptSink();
        await expect(
          submitAuthorizedBatch({
            submissionId: SUBMISSION_ID,
            request: _makeRequest(new AbortController().signal),
            provider: _makeProvider(async () => {
              return { batchId: badBatchId };
            }),
            receiptSink: liveSink,
          }),
        ).resolves.toEqual({ batchId: badBatchId });
        expect(liveSink).not.toHaveBeenCalled();

        const postAbortSink = _makeReceiptSink();
        const pendingPost = await _abortPendingPost({
          submissionId: SUBMISSION_ID,
          receiptSink: postAbortSink,
        });
        pendingPost.resolve({ batchId: badBatchId });
        await Promise.resolve();
        await Promise.resolve();
        expect(postAbortSink).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
      });

      expect(rejections).toEqual([]);
    },
  );

  it("swallows receiptSink failures cleanly without unhandled rejections", async () => {
    const rejections = await _collectUnhandledRejections(async () => {
      const receiptSink = _makeReceiptSink(async () => {
        throw new Error("Transient reconcile transport failure");
      });
      const pendingPost = await _abortPendingPost({
        submissionId: SUBMISSION_ID,
        receiptSink,
      });

      pendingPost.resolve({ batchId: "batch_sink_throws" });
      await Promise.resolve();
      await Promise.resolve();

      expect(receiptSink).toHaveBeenCalledTimes(1);
    });

    expect(rejections).toEqual([]);
  });
});
