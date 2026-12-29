/**
 * Unit tests for `createGeoapifyBatchProvider` response byte caps, chunked
 * stream overflow cancellation, non-stream fallback limits, and invalid
 * byte-limit configuration guards.
 */
import {
  BASE_URL,
  captureRejection,
  collectUnhandledRejections,
  expectSanitizedProviderError,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import {
  createGeoapifyBatchProvider,
  MAX_READ_RESPONSE_BYTES,
  MAX_SUBMIT_RESPONSE_BYTES,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { MAX_READ_CANDIDATES_PER_ITEM } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/parseGeoapifyBatchReadBody";
import { describe, expect, it, vi } from "vitest";

function _makeChunkedOverflowStream(
  options: Readonly<{
    chunkSize: number;
    maxChunks: number;
    onCancel: () => void;
    onPull: () => void;
  }>,
): ReadableStream<Uint8Array> {
  let emitted = 0;
  return new ReadableStream<Uint8Array>(
    {
      pull: (controller) => {
        options.onPull();
        emitted += 1;
        if (emitted > options.maxChunks) {
          controller.close();
          return;
        }
        controller.enqueue(new Uint8Array(options.chunkSize).fill(0x61));
      },
      cancel: () => {
        options.onCancel();
      },
    },
    { highWaterMark: 0 },
  );
}

describe("createGeoapifyBatchProvider response byte limits", () => {
  it("exports expected default response byte and candidate limits", () => {
    expect(MAX_SUBMIT_RESPONSE_BYTES).toBe(64 * 1024);
    expect(MAX_READ_RESPONSE_BYTES).toBe(16 * 1024 * 1024);
    expect(MAX_READ_CANDIDATES_PER_ITEM).toBe(50);
  });

  it("cancels and unlocks chunked submitBatch stream on overflow without replaying", async () => {
    let postCount = 0;
    let pullCount = 0;
    const cancelSpy = vi.fn();
    const stream = _makeChunkedOverflowStream({
      chunkSize: 64,
      maxChunks: 10,
      onPull: () => {
        pullCount += 1;
      },
      onCancel: cancelSpy,
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      maxSubmitResponseBytes: 128,
      fetchFn: vi.fn<typeof fetch>(async () => {
        postCount += 1;
        return new Response(stream, { status: 202 });
      }),
    });

    let caughtError: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      caughtError = await captureRejection(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      );
    });

    expect(postCount).toBe(1);
    expect(pullCount).toBe(3);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(stream.locked).toBe(false);
    expect(unhandled).toEqual([]);
    expectSanitizedProviderError({
      error: caughtError,
      classification: "ambiguous",
      code: "geoapify_invalid_response",
    });
  });

  it("cancels and unlocks chunked readBatch stream on overflow and stops pulling chunks", async () => {
    let pullCount = 0;
    const cancelSpy = vi.fn();
    const stream = _makeChunkedOverflowStream({
      chunkSize: 100,
      maxChunks: 20,
      onPull: () => {
        pullCount += 1;
      },
      onCancel: cancelSpy,
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      maxReadResponseBytes: 256,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return new Response(stream, { status: 200 });
      }),
    });

    let caughtError: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      caughtError = await captureRejection(
        provider.readBatch({ batchId: SECRET_BATCH_ID }),
      );
    });

    expect(pullCount).toBe(3);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(stream.locked).toBe(false);
    expect(unhandled).toEqual([]);
    expectSanitizedProviderError({
      error: caughtError,
      classification: "read_failed",
      code: "geoapify_invalid_response",
    });
  });

  it("rejects non-stream response.text() fallback exceeding UTF-8 byte cap", async () => {
    const submitBody = JSON.stringify({
      id: SECRET_BATCH_ID,
      status: "pending",
      note: "é".repeat(30),
    });
    const readBody = JSON.stringify([
      { query: { text: "é".repeat(30) }, lat: -12.04, lon: -77.04 },
    ]);
    expect(submitBody.length).toBeLessThanOrEqual(90);
    expect(Buffer.byteLength(submitBody, "utf8")).toBeGreaterThan(90);
    expect(readBody.length).toBeLessThanOrEqual(90);
    expect(Buffer.byteLength(readBody, "utf8")).toBeGreaterThan(90);

    const makeFallbackResponse = ({
      body,
      status,
    }: {
      body: string;
      status: number;
    }) => {
      const response = new Response(null, { status });
      vi.spyOn(response, "text").mockResolvedValue(body);
      return response;
    };

    const submitProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      maxSubmitResponseBytes: 90,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeFallbackResponse({ body: submitBody, status: 202 });
      }),
    });
    const readProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      maxReadResponseBytes: 90,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeFallbackResponse({ body: readBody, status: 200 });
      }),
    });

    const submitError = await captureRejection(
      submitProvider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );
    const readError = await captureRejection(
      readProvider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error: submitError,
      classification: "ambiguous",
      code: "geoapify_invalid_response",
    });
    expectSanitizedProviderError({
      error: readError,
      classification: "read_failed",
      code: "geoapify_invalid_response",
    });
  });

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid byte limit %s pre-dispatch with zero fetch calls",
    async (badLimit) => {
      const fetchFn = vi.fn<typeof fetch>();
      const badSubmitProvider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        maxSubmitResponseBytes: badLimit,
        fetchFn,
      });
      const badReadProvider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        maxReadResponseBytes: badLimit,
        fetchFn,
      });

      const submitError = await captureRejection(
        badSubmitProvider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      );
      const readError = await captureRejection(
        badReadProvider.readBatch({ batchId: SECRET_BATCH_ID }),
      );

      expect(fetchFn).not.toHaveBeenCalled();
      expectSanitizedProviderError({
        error: submitError,
        classification: "not_dispatched",
        code: "geoapify_not_dispatched",
      });
      expectSanitizedProviderError({
        error: readError,
        classification: "read_failed",
        code: "geoapify_not_dispatched",
      });
    },
  );
});
