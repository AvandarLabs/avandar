import {
  BASE_URL,
  captureRejection,
  collectUnhandledRejections,
  expectSanitizedProviderError,
  makeStalledReadableStream,
  RAW_UPSTREAM_SENTINEL,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import {
  createGeoapifyBatchProvider,
  MAX_READ_RESPONSE_BYTES,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { executeGeoapifyBatchRequest } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/executeGeoapifyBatchRequest";
import { afterEach, describe, expect, it, vi } from "vitest";

describe("createGeoapifyBatchProvider response shims and direct request guards", () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("falls back to response.text() and maps results when response.body is undefined", async () => {
    const response = new Response(
      JSON.stringify([
        { query: { text: SECRET_ADDRESS }, lat: -12.04, lon: -77.04 },
      ]),
      { status: 200 },
    );
    Object.defineProperty(response, "body", { value: undefined });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    await expect(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    ).resolves.toEqual([
      {
        text: SECRET_ADDRESS,
        isFound: true,
        latitude: -12.04,
        longitude: -77.04,
        label: undefined,
        confidence: undefined,
        resultType: undefined,
      },
    ]);
  });

  it("replaces a valid-shaped spoofed provider error from response.text() with geoapify_network_error", async () => {
    const spoofed = Object.assign(
      new Error(`${SECRET_API_KEY} ${SECRET_ADDRESS}`),
      {
        name: "GeocodeBatchProviderError",
        code: "geoapify_refused",
        classification: "refused",
      },
    );
    const response = new Response(null, { status: 200 });
    vi.spyOn(response, "text").mockRejectedValue(spoofed);
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_network_error",
    });
  });

  it("rejects as geoapify_network_error when reading response.body throws", async () => {
    const response = new Response("{}", { status: 200 });
    Object.defineProperty(response, "body", {
      get: () => {
        throw new Error(`${SECRET_API_KEY} ${SECRET_ADDRESS}`);
      },
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_network_error",
    });
  });

  it("rejects as geoapify_network_error when accessing body.getReader throws", async () => {
    const stream = makeStalledReadableStream();
    Object.defineProperty(stream, "getReader", {
      get: () => {
        throw new Error(`${RAW_UPSTREAM_SENTINEL} ${SECRET_API_KEY}`);
      },
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return new Response(stream, { status: 200 });
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_network_error",
    });
  });

  it("rejects as geoapify_network_error when the response stream is already locked", async () => {
    const stream = makeStalledReadableStream();
    const response = new Response(stream, { status: 200 });
    const existingReader = stream.getReader();
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    try {
      const error = await captureRejection(
        provider.readBatch({ batchId: SECRET_BATCH_ID }),
      );

      expectSanitizedProviderError({
        error,
        classification: "read_failed",
        code: "geoapify_network_error",
      });
    } finally {
      existingReader.releaseLock();
    }
  });

  it("rejects as geoapify_network_error when reading response.status throws", async () => {
    const response = new Response("{}", { status: 200 });
    Object.defineProperty(response, "status", {
      get: () => {
        throw new Error(`${SECRET_API_KEY} ${SECRET_ADDRESS}`);
      },
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_network_error",
    });
  });

  it("resolves cleanly with zero unhandled rejections if reader.releaseLock() throws", async () => {
    const payload = JSON.stringify([
      { query: { text: SECRET_ADDRESS }, lat: -12.04, lon: -77.04 },
    ]);
    const bytes = new TextEncoder().encode(payload);
    let wasRead = false;
    const fakeBody = {
      getReader: () => {
        return {
          read: async () => {
            if (!wasRead) {
              wasRead = true;
              return { done: false as const, value: bytes };
            }
            return { done: true as const, value: undefined };
          },
          cancel: async () => {},
          releaseLock: () => {
            throw new Error(RAW_UPSTREAM_SENTINEL);
          },
        };
      },
    };
    const response = new Response(null, { status: 200 });
    Object.defineProperty(response, "body", { value: fakeBody });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 100,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return response;
      }),
    });

    let results: unknown;
    const unhandled = await collectUnhandledRejections(async () => {
      results = await provider.readBatch({ batchId: SECRET_BATCH_ID });
    });

    expect(unhandled).toEqual([]);
    expect(results).toEqual([
      {
        text: SECRET_ADDRESS,
        isFound: true,
        latitude: -12.04,
        longitude: -77.04,
        label: undefined,
        confidence: undefined,
        resultType: undefined,
      },
    ]);
  });

  it("skips fetch and timers when executeGeoapifyBatchRequest receives an already-aborted signal", async () => {
    vi.useFakeTimers();
    const caller = new AbortController();
    caller.abort(new Error(SECRET_API_KEY));
    const fetchFn = vi.fn<typeof fetch>();

    const error = await captureRejection(
      executeGeoapifyBatchRequest({
        url: new URL(`${BASE_URL}/v1/batch/geocode/search`),
        init: { method: "GET", redirect: "manual" },
        fetchFn,
        requestTimeoutMs: 5_000,
        maxResponseBytes: MAX_READ_RESPONSE_BYTES,
        callerSignal: caller.signal,
        postDispatchClassification: "read_failed",
      }),
    );

    expect(fetchFn).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_aborted",
    });
  });
});
