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

describe("createGeoapifyBatchProvider submitBatch post-dispatch failures", () => {
  it.each([301, 302, 307, 308])(
    "rejects HTTP %i redirect as ambiguous with one POST and cancels body",
    async (status) => {
      let postCount = 0;
      const cancelSpy = vi.fn(async () => {});
      const provider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn: vi.fn<typeof fetch>(async () => {
          postCount += 1;
          return new Response(
            new ReadableStream<Uint8Array>({ cancel: cancelSpy }),
            { status },
          );
        }),
        isCertifiedRefusal: () => {
          return true;
        },
      });

      const error = await captureRejection(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      );

      expect(postCount).toBe(1);
      expect(cancelSpy).toHaveBeenCalledTimes(1);
      expectSanitizedProviderError({
        error,
        classification: "ambiguous",
        code: "geoapify_redirect",
      });
    },
  );

  it("rejects opaque redirect responses as ambiguous and cancels body", async () => {
    let postCount = 0;
    const cancelSpy = vi.fn(async () => {});
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        postCount += 1;
        return makeOpaqueRedirectResponse(cancelSpy);
      }),
      isCertifiedRefusal: () => {
        return true;
      },
    });

    const error = await captureRejection(
      provider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );

    expect(postCount).toBe(1);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expectSanitizedProviderError({
      error,
      classification: "ambiguous",
      code: "geoapify_redirect",
    });
  });

  it("rejects responses with redirected=true as ambiguous and cancels body", async () => {
    let postCount = 0;
    const cancelSpy = vi.fn(async () => {});
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 100,
      fetchFn: vi.fn<typeof fetch>(async () => {
        postCount += 1;
        const response = new Response(
          new ReadableStream<Uint8Array>({ cancel: cancelSpy }),
          { status: 202 },
        );
        Object.defineProperty(response, "redirected", { value: true });
        return response;
      }),
      isCertifiedRefusal: () => {
        return true;
      },
    });

    const error = await captureRejection(
      provider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );

    expect(postCount).toBe(1);
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expectSanitizedProviderError({
      error,
      classification: "ambiguous",
      code: "geoapify_redirect",
    });
  });

  it.each([400, 401, 403, 429, 500, 503])(
    "defaults HTTP %i to ambiguous with one POST and cancels unread body",
    async (status) => {
      let postCount = 0;
      const cancelSpy = vi.fn(async () => {});
      const provider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn: vi.fn<typeof fetch>(async () => {
          postCount += 1;
          return new Response(
            new ReadableStream<Uint8Array>({ cancel: cancelSpy }),
            { status },
          );
        }),
      });

      const error = await captureRejection(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      );

      expect(postCount).toBe(1);
      expect(cancelSpy).toHaveBeenCalledTimes(1);
      expectSanitizedProviderError({
        error,
        classification: "ambiguous",
        code: "geoapify_http_error",
      });
    },
  );

  it("classifies HTTP errors as refused only when isCertifiedRefusal certifies status", async () => {
    let postCount = 0;
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(async () => {
        postCount += 1;
        return makeJsonResponse({
          body: { message: `${RAW_UPSTREAM_SENTINEL} ${SECRET_ADDRESS}` },
          status: 400,
        });
      })
      .mockImplementationOnce(async () => {
        postCount += 1;
        return makeJsonResponse({
          body: { message: `${RAW_UPSTREAM_SENTINEL} ${SECRET_ADDRESS}` },
          status: 500,
        });
      });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
      isCertifiedRefusal: ({ status }) => {
        return status === 400;
      },
    });

    const certifiedError = await captureRejection(
      provider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );
    const uncertifiedError = await captureRejection(
      provider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );

    expect(postCount).toBe(2);
    expectSanitizedProviderError({
      error: certifiedError,
      classification: "refused",
      code: "geoapify_refused",
    });
    expectSanitizedProviderError({
      error: uncertifiedError,
      classification: "ambiguous",
      code: "geoapify_http_error",
    });
  });

  it("fails closed to ambiguous when isCertifiedRefusal throws", async () => {
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({ body: {}, status: 400 });
      }),
      isCertifiedRefusal: () => {
        throw new Error(RAW_UPSTREAM_SENTINEL);
      },
    });

    const error = await captureRejection(
      provider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );

    expectSanitizedProviderError({
      error,
      classification: "ambiguous",
      code: "geoapify_http_error",
    });
  });

  it("classifies async and sync fetch throws as ambiguous and drops raw error fields", async () => {
    const rawError = Object.assign(
      new TypeError(
        `connect ECONNREFUSED ${BASE_URL}?apiKey=${SECRET_API_KEY} ${SECRET_ADDRESS}`,
      ),
      { name: RAW_UPSTREAM_SENTINEL, code: RAW_UPSTREAM_SENTINEL },
    );
    const asyncProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        throw rawError;
      }),
    });
    const syncProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(() => {
        throw new DOMException(
          `${RAW_UPSTREAM_SENTINEL} ${SECRET_API_KEY}`,
          "TimeoutError",
        );
      }),
    });

    const asyncError = await captureRejection(
      asyncProvider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );
    const syncError = await captureRejection(
      syncProvider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );

    expectSanitizedProviderError({
      error: asyncError,
      classification: "ambiguous",
      code: "geoapify_network_error",
    });
    expectSanitizedProviderError({
      error: syncError,
      classification: "ambiguous",
      code: "geoapify_network_error",
    });
  });

  it("classifies invalid JSON on HTTP 202 as ambiguous without replaying", async () => {
    let postCount = 0;
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        postCount += 1;
        return new Response(`<html>${SECRET_ADDRESS}</html>`, {
          status: 202,
        });
      }),
    });

    const error = await captureRejection(
      provider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
      }),
    );

    expect(postCount).toBe(1);
    expectSanitizedProviderError({
      error,
      classification: "ambiguous",
      code: "geoapify_invalid_response",
    });
  });

  it.each([
    { label: "missing id", body: { status: "pending" } },
    { label: "empty id", body: { id: "" } },
    { label: "whitespace id", body: { id: "   " } },
    { label: "padded id", body: { id: " batch-1 " } },
    { label: "inner whitespace id", body: { id: "batch 1" } },
    {
      label: "URL id",
      body: { id: `${BASE_URL}/v1/batch/geocode/search?id=123` },
    },
    { label: "scheme id", body: { id: "https:batch-1" } },
    { label: "slash id", body: { id: "batch/1" } },
    { label: "query id", body: { id: "batch?id=1" } },
    { label: "hash id", body: { id: "batch#1" } },
    { label: "backslash id", body: { id: "batch\\1" } },
    { label: "non-ASCII id", body: { id: "batch-perú" } },
    { label: "over-length id", body: { id: "a".repeat(257) } },
    { label: "numeric id", body: { id: 12345 } },
    { label: "array payload", body: [{ id: SECRET_BATCH_ID }] },
  ])(
    "rejects $label in accepted response as ambiguous without replaying",
    async ({ body }) => {
      let postCount = 0;
      const provider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn: vi.fn<typeof fetch>(async () => {
          postCount += 1;
          return makeJsonResponse({ body, status: 202 });
        }),
      });

      const error = await captureRejection(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      );

      expect(postCount).toBe(1);
      expectSanitizedProviderError({
        error,
        classification: "ambiguous",
        code: "geoapify_invalid_response",
      });
    },
  );
});
