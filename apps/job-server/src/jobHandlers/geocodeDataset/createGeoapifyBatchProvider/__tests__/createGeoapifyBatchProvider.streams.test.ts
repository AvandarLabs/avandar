import { getEventListeners } from "node:events";
import {
  BASE_URL,
  captureRejection,
  collectUnhandledRejections,
  expectSanitizedProviderError,
  makeStalledReadableStream,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { afterEach, describe, expect, it, vi } from "vitest";

const DEFAULT_SUBMIT = {
  texts: [SECRET_ADDRESS],
  countryCode: "pe",
  language: "es",
} as const;

describe("createGeoapifyBatchProvider stream reading and abort races", () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("cancels an abandoned response body when fetch resolves and caller aborts in the same turn", async () => {
    const caller = new AbortController();
    const deferredFetch = Promise.withResolvers<Response>();
    const cancelSpy = vi.fn(async () => {});
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 5_000,
      fetchFn: vi.fn<typeof fetch>(() => {
        return deferredFetch.promise;
      }),
    });

    const pending = captureRejection(
      provider.submitBatch({ ...DEFAULT_SUBMIT, signal: caller.signal }),
    );
    deferredFetch.resolve(
      new Response(makeStalledReadableStream(cancelSpy), { status: 202 }),
    );
    caller.abort();
    const error = await pending;

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(getEventListeners(caller.signal, "abort")).toEqual([]);
    expectSanitizedProviderError({
      error,
      classification: "ambiguous",
      code: "geoapify_aborted",
    });
  });

  it("cancels a stream-backed response via reader.cancel() even when the response owns a text property", async () => {
    const cancelSpy = vi.fn(async () => {});
    const stalledStream = makeStalledReadableStream(cancelSpy);
    const response = new Response(stalledStream, { status: 200 });
    Object.defineProperty(response, "text", {
      value: () => {
        return Response.prototype.text.call(response);
      },
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 25,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(stalledStream.locked).toBe(false);
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_timeout",
    });
  });

  it("fails immediately as geoapify_network_error with zero unhandled rejections on a non-Uint8Array chunk", async () => {
    const badStream = new ReadableStream({
      start: (controller) => {
        controller.enqueue("not-a-uint8array-chunk");
        controller.close();
      },
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 100,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return new Response(badStream, { status: 200 });
      }),
    });

    let caughtError: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      caughtError = await captureRejection(
        provider.readBatch({ batchId: SECRET_BATCH_ID }),
      );
    });

    expect(badStream.locked).toBe(false);
    expect(unhandled).toEqual([]);
    expectSanitizedProviderError({
      error: caughtError,
      classification: "read_failed",
      code: "geoapify_network_error",
    });
  });

  it("replaces a secret-laden stream error with geoapify_network_error and unlocks the stream", async () => {
    const streamErrorBody = new ReadableStream<Uint8Array>({
      start: (controller) => {
        controller.error(new Error(`${SECRET_API_KEY} ${SECRET_ADDRESS}`));
      },
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return new Response(streamErrorBody, { status: 200 });
      }),
    });

    const streamError = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expect(streamErrorBody.locked).toBe(false);
    expectSanitizedProviderError({
      error: streamError,
      classification: "read_failed",
      code: "geoapify_network_error",
    });
  });

  it("aborts an in-flight readBatch body stream as read_failed, unlocks it, and removes listeners", async () => {
    const caller = new AbortController();
    const cancelSpy = vi.fn(() => {
      return new Promise<void>(() => {});
    });
    const stream = makeStalledReadableStream(cancelSpy);
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 5_000,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return new Response(stream, { status: 200 });
      }),
    });

    const pending = captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID, signal: caller.signal }),
    );
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
    expect(stream.locked).toBe(true);
    caller.abort(new Error(SECRET_ADDRESS));
    const error = await pending;

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(stream.locked).toBe(false);
    expect(getEventListeners(caller.signal, "abort")).toEqual([]);
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_aborted",
    });
  });

  it("aborts an in-flight submitBatch body stream as ambiguous without a second POST", async () => {
    const caller = new AbortController();
    let postCount = 0;
    const cancelSpy = vi.fn(async () => {});
    const stream = makeStalledReadableStream(cancelSpy);
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 5_000,
      fetchFn: vi.fn<typeof fetch>(async () => {
        postCount += 1;
        return new Response(stream, { status: 202 });
      }),
    });

    const pending = captureRejection(
      provider.submitBatch({ ...DEFAULT_SUBMIT, signal: caller.signal }),
    );
    await new Promise((resolve) => {
      setImmediate(resolve);
    });
    caller.abort();
    const error = await pending;

    expect(postCount).toBe(1);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(stream.locked).toBe(false);
    expect(getEventListeners(caller.signal, "abort")).toEqual([]);
    expectSanitizedProviderError({
      error,
      classification: "ambiguous",
      code: "geoapify_aborted",
    });
  });

  it("decodes split UTF-8 chunks and clears timers and listeners on success", async () => {
    vi.useFakeTimers();
    const caller = new AbortController();
    const label = "Parque de Perú";
    const payload = JSON.stringify([
      {
        query: { text: label },
        lat: -12.0464,
        lon: -77.0428,
        formatted: label,
        result_type: "city",
        rank: { confidence: 0.9 },
      },
    ]);
    const bytes = new TextEncoder().encode(`\uFEFF${payload}`);
    const splitIndex = bytes.indexOf(0xc3) + 1;
    const stream = new ReadableStream<Uint8Array>({
      start: (controller) => {
        controller.enqueue(bytes.subarray(0, splitIndex));
        controller.enqueue(bytes.subarray(splitIndex));
        controller.close();
      },
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return new Response(stream, { status: 200 });
      }),
    });

    await expect(
      provider.readBatch({ batchId: SECRET_BATCH_ID, signal: caller.signal }),
    ).resolves.toEqual([
      {
        text: label,
        isFound: true,
        latitude: -12.0464,
        longitude: -77.0428,
        label,
        confidence: 0.9,
        resultType: "city",
      },
    ]);
    expect(stream.locked).toBe(false);
    expect(getEventListeners(caller.signal, "abort")).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
