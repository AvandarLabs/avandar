import { getEventListeners } from "node:events";
import {
  BASE_URL,
  captureRejection,
  collectUnhandledRejections,
  expectSanitizedProviderError,
  makeJsonResponse,
  makeStalledReadableStream,
  RAW_UPSTREAM_SENTINEL,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import {
  createGeoapifyBatchProvider,
  GEOAPIFY_BATCH_REQUEST_TIMEOUT_MS,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { afterEach, describe, expect, it, vi } from "vitest";

const DEFAULT_SUBMIT = {
  texts: [SECRET_ADDRESS],
  countryCode: "pe",
  language: "es",
} as const;

describe("createGeoapifyBatchProvider deadlines and cancellation", () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("bounds fetch and body reading under one shared 30-second default deadline", async () => {
    vi.useFakeTimers();
    const cancelSpy = vi.fn(() => {
      return new Promise<void>(() => {});
    });
    const stalledStream = makeStalledReadableStream(cancelSpy);
    const fetchFn = vi.fn<typeof fetch>(() => {
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve(new Response(stalledStream, { status: 202 }));
        }, 20_000);
      });
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    const settled = vi.fn();
    const errorPromise = captureRejection(
      provider.submitBatch(DEFAULT_SUBMIT),
    ).then((caught) => {
      settled();
      return caught;
    });

    await vi.advanceTimersByTimeAsync(GEOAPIFY_BATCH_REQUEST_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    expect(stalledStream.locked).toBe(true);

    await vi.advanceTimersByTimeAsync(1);
    expect(settled).toHaveBeenCalledTimes(1);
    const error = await errorPromise;

    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(stalledStream.locked).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expectSanitizedProviderError({
      error,
      classification: "ambiguous",
      code: "geoapify_timeout",
    });
  });

  it("accepts a confirmed 202 submit even if wall-clock Date.now() jumps forward", async () => {
    const startWallClock = 1_700_000_000_000;
    let currentWallClock = startWallClock;
    vi.spyOn(Date, "now").mockImplementation(() => {
      return currentWallClock;
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 5_000,
      fetchFn: vi.fn<typeof fetch>(async () => {
        currentWallClock = startWallClock + 60_000;
        return makeJsonResponse({ body: { id: SECRET_BATCH_ID }, status: 202 });
      }),
    });

    await expect(provider.submitBatch(DEFAULT_SUBMIT)).resolves.toEqual({
      batchId: SECRET_BATCH_ID,
    });
  });

  it("times out a hanging submit fetch and cancels a late response body cleanly", async () => {
    const deferredFetch = Promise.withResolvers<Response>();
    let postCount = 0;
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 25,
      fetchFn: vi.fn<typeof fetch>(() => {
        postCount += 1;
        return deferredFetch.promise;
      }),
    });

    const lateCancelSpy = vi.fn(async () => {});
    let caughtError: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      caughtError = await captureRejection(
        provider.submitBatch(DEFAULT_SUBMIT),
      );
      deferredFetch.resolve(
        new Response(makeStalledReadableStream(lateCancelSpy), { status: 202 }),
      );
    });

    expect(postCount).toBe(1);
    expect(lateCancelSpy).toHaveBeenCalledTimes(1);
    expect(unhandled).toEqual([]);
    expectSanitizedProviderError({
      error: caughtError,
      classification: "ambiguous",
      code: "geoapify_timeout",
    });
  });

  it("times out a hanging response.text() fallback when body lacks getReader and swallows late rejection", async () => {
    const deferredText = Promise.withResolvers<string>();
    const cancelSpy = vi.fn(async () => {
      throw new Error(RAW_UPSTREAM_SENTINEL);
    });
    const response = new Response(null, { status: 200 });
    Object.defineProperty(response, "body", {
      value: { cancel: cancelSpy },
    });
    vi.spyOn(response, "text").mockReturnValue(deferredText.promise);
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 25,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    let caughtError: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      caughtError = await captureRejection(
        provider.readBatch({ batchId: SECRET_BATCH_ID }),
      );
      deferredText.reject(
        new Error(`${RAW_UPSTREAM_SENTINEL} ${SECRET_API_KEY}`),
      );
    });

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(unhandled).toEqual([]);
    expectSanitizedProviderError({
      error: caughtError,
      classification: "read_failed",
      code: "geoapify_timeout",
    });
  });

  it("aborts an in-flight submit fetch as ambiguous and swallows late rejections", async () => {
    const caller = new AbortController();
    const deferredFetch = Promise.withResolvers<Response>();
    let postCount = 0;
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 5_000,
      fetchFn: vi.fn<typeof fetch>(() => {
        postCount += 1;
        return deferredFetch.promise;
      }),
    });

    let caughtError: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      const pending = captureRejection(
        provider.submitBatch({ ...DEFAULT_SUBMIT, signal: caller.signal }),
      );
      caller.abort(new Error(`${SECRET_API_KEY} ${SECRET_ADDRESS}`));
      caughtError = await pending;
      deferredFetch.reject(new Error(RAW_UPSTREAM_SENTINEL));
    });

    expect(postCount).toBe(1);
    expect(getEventListeners(caller.signal, "abort")).toEqual([]);
    expect(unhandled).toEqual([]);
    expectSanitizedProviderError({
      error: caughtError,
      classification: "ambiguous",
      code: "geoapify_aborted",
    });
  });

  it("preserves whichever cause fired first between caller abort and timeout", async () => {
    vi.useFakeTimers();
    const firstCaller = new AbortController();
    const secondCaller = new AbortController();
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 100,
      fetchFn: vi.fn<typeof fetch>(() => {
        return new Promise<Response>(() => {});
      }),
    });

    const abortFirstPending = captureRejection(
      provider.readBatch({
        batchId: SECRET_BATCH_ID,
        signal: firstCaller.signal,
      }),
    );
    await vi.advanceTimersByTimeAsync(20);
    firstCaller.abort();
    await vi.advanceTimersByTimeAsync(200);
    const abortFirstError = await abortFirstPending;

    const timeoutFirstPending = captureRejection(
      provider.readBatch({
        batchId: SECRET_BATCH_ID,
        signal: secondCaller.signal,
      }),
    );
    await vi.advanceTimersByTimeAsync(100);
    secondCaller.abort();
    const timeoutFirstError = await timeoutFirstPending;

    expect(vi.getTimerCount()).toBe(0);
    expectSanitizedProviderError({
      error: abortFirstError,
      classification: "read_failed",
      code: "geoapify_aborted",
    });
    expectSanitizedProviderError({
      error: timeoutFirstError,
      classification: "read_failed",
      code: "geoapify_timeout",
    });
  });
});
