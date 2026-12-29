import {
  BASE_URL,
  captureRejection,
  expectSanitizedProviderError,
  makeJsonResponse,
  makeOpaqueRedirectResponse,
  RAW_UPSTREAM_SENTINEL,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { describe, expect, it, vi } from "vitest";

describe("createGeoapifyBatchProvider readBatch fail-closed errors", () => {
  it.each([
    { label: "non-pending 202 object", status: 202, body: { status: "error" } },
    { label: "empty 202 object", status: 202, body: {} },
    { label: "array on 202", status: 202, body: [] },
    { label: "non-pending 200 object", status: 200, body: { status: "done" } },
    {
      label: "contradictory pending object with results",
      status: 200,
      body: { status: "pending", results: [] },
    },
    {
      label: "bare item without coordinates or explicit miss marker",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS } }],
    },
    {
      label: "missing query text",
      status: 200,
      body: [{ query: {}, lat: 10, lon: 20 }],
    },
    {
      label: "blank query text",
      status: 200,
      body: [{ query: { text: "   " }, lat: 10, lon: 20 }],
    },
    {
      label: "partial coordinates with lat only",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, lat: -12.04 }],
    },
    {
      label: "partial coordinates with lon only",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, lon: -77.04 }],
    },
    {
      label: "null coordinates",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, lat: null, lon: null }],
    },
    {
      label: "out-of-range latitude",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, lat: 95, lon: 10 }],
    },
    {
      label: "out-of-range longitude",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, lat: 10, lon: -200 }],
    },
    {
      label: "string coordinates",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, lat: "10", lon: "20" }],
    },
    {
      label: "contradictory not_found with coordinates",
      status: 200,
      body: [
        {
          query: { text: SECRET_ADDRESS },
          status: "not_found",
          lat: 10,
          lon: 20,
        },
      ],
    },
    {
      label: "wrapped candidate with invalid coordinates",
      status: 200,
      body: [
        {
          query: { text: SECRET_ADDRESS },
          results: [
            { lat: -12.04, lon: -77.04 },
            { lat: 91, lon: -77.04 },
          ],
        },
      ],
    },
    {
      label: "wrapped candidate with partial coordinates",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, results: [{ lat: -12.04 }] }],
    },
    {
      label: "wrapped empty results with error status",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, results: [], status: "error" }],
    },
    {
      label: "hybrid item with results and outer coordinates",
      status: 200,
      body: [
        {
          query: { text: SECRET_ADDRESS },
          lat: -12.04,
          lon: -77.04,
          results: [],
        },
      ],
    },
    {
      label: "non-array results property",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, results: null }],
    },
    {
      label: "unverified empty wrapped results",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, results: [] }],
    },
    {
      label: "unverified empty wrapped results with not_found status",
      status: 200,
      body: [
        { query: { text: SECRET_ADDRESS }, results: [], status: "not_found" },
      ],
    },
    {
      label: "empty wrapped results carrying error field",
      status: 200,
      body: [
        { query: { text: SECRET_ADDRESS }, results: [], error: "rate_limited" },
      ],
    },
    {
      label: "unverified flat not_found item",
      status: 200,
      body: [{ query: { text: SECRET_ADDRESS }, status: "not_found" }],
    },
    {
      label: "flat not_found item carrying error field",
      status: 200,
      body: [
        {
          query: { text: SECRET_ADDRESS },
          status: "not_found",
          error: "upstream_failed",
        },
      ],
    },
    {
      label: "flat coordinate item carrying error field",
      status: 200,
      body: [
        {
          query: { text: SECRET_ADDRESS },
          lat: -12.04,
          lon: -77.04,
          error: "partial",
        },
      ],
    },
    {
      label: "HTTP 200 pending payload carrying error field",
      status: 200,
      body: { status: "pending", error: "upstream_error" },
    },
    {
      label: "HTTP 202 pending payload carrying error field",
      status: 202,
      body: { status: "pending", error: "upstream_error" },
    },
    {
      label: "wrapped candidate carrying error field",
      status: 200,
      body: [
        {
          query: { text: SECRET_ADDRESS },
          results: [{ lat: -12.04, lon: -77.04, error: "corrupt" }],
        },
      ],
    },
    {
      label: "HTTP 200 array exceeding 1,000 items",
      status: 200,
      body: Array.from({ length: 1_001 }, (_, index) => {
        return {
          query: { text: `Address ${index}` },
          lat: -12.04,
          lon: -77.04,
        };
      }),
    },
    {
      label: "wrapped item exceeding 50 candidates",
      status: 200,
      body: [
        {
          query: { text: SECRET_ADDRESS },
          results: Array.from({ length: 51 }, () => {
            return { lat: -12.04, lon: -77.04 };
          }),
        },
      ],
    },
  ])("fails closed with read_failed on $label", async ({ status, body }) => {
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({ body, status });
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_invalid_response",
    });
  });

  it("fails closed as geoapify_redirect on opaque redirects and cancels body", async () => {
    const cancelSpy = vi.fn(async () => {});
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeOpaqueRedirectResponse(cancelSpy);
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_redirect",
    });
  });

  it("fails closed as geoapify_redirect when response.redirected is true", async () => {
    const cancelSpy = vi.fn(async () => {});
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 100,
      fetchFn: vi.fn<typeof fetch>(async () => {
        const response = new Response(
          new ReadableStream<Uint8Array>({ cancel: cancelSpy }),
          { status: 200 },
        );
        Object.defineProperty(response, "redirected", { value: true });
        return response;
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_redirect",
    });
  });

  it("fails closed as geoapify_http_error on upstream HTTP error statuses", async () => {
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({
          body: { detail: `${RAW_UPSTREAM_SENTINEL} ${SECRET_ADDRESS}` },
          status: 503,
        });
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_http_error",
    });
  });

  it("fails closed as geoapify_invalid_response on malformed 202 JSON", async () => {
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return new Response(`not-json ${SECRET_ADDRESS}`, { status: 202 });
      }),
    });

    const error = await captureRejection(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_invalid_response",
    });
  });

  it("fails closed as geoapify_network_error on network throws cleanly", async () => {
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        throw new Error(
          `${RAW_UPSTREAM_SENTINEL} ${BASE_URL}?apiKey=${SECRET_API_KEY}`,
        );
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

  it.each(["not_found", "failed", "pending", "error", null, 500] as const)(
    "fails closed with read_failed when a wrapped candidate at index 0 or index 1 has contradictory status %j",
    async (badStatus) => {
      const payloads = [
        [
          {
            query: { text: SECRET_ADDRESS },
            results: [{ lat: -12.04, lon: -77.04, status: badStatus }],
          },
        ],
        [
          {
            query: { text: SECRET_ADDRESS },
            results: [
              { lat: -12.04, lon: -77.04, status: "ok" },
              { lat: -12.05, lon: -77.05, status: badStatus },
            ],
          },
        ],
      ];

      await Promise.all(
        payloads.map(async (body) => {
          const provider = createGeoapifyBatchProvider({
            apiKey: SECRET_API_KEY,
            baseUrl: BASE_URL,
            fetchFn: vi.fn<typeof fetch>(async () => {
              return makeJsonResponse({ body, status: 200 });
            }),
          });
          const error = await captureRejection(
            provider.readBatch({ batchId: SECRET_BATCH_ID }),
          );
          expectSanitizedProviderError({
            error,
            classification: "read_failed",
            code: "geoapify_invalid_response",
          });
        }),
      );
    },
  );
});
