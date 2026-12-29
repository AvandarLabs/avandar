import {
  BASE_URL,
  captureRejection,
  expectSanitizedProviderError,
  makeJsonResponse,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import {
  createGeoapifyBatchProvider,
  MAX_GEOCODE_BATCH_SIZE,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import {
  createGeocodeBatchProviderError,
  isGeocodeBatchProviderError,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeBatchProvider.types";
import { describe, expect, it, vi } from "vitest";

describe("isGeocodeBatchProviderError", () => {
  it("recognizes only valid provider errors with allowlisted code and classification", () => {
    const valid = createGeocodeBatchProviderError({
      code: "geoapify_ambiguous",
      classification: "ambiguous",
    });
    const wrongCode = Object.assign(new Error("bad"), {
      name: "GeocodeBatchProviderError",
      code: "arbitrary_code",
      classification: "ambiguous",
    });
    const wrongClassification = Object.assign(new Error("bad"), {
      name: "GeocodeBatchProviderError",
      code: "geoapify_ambiguous",
      classification: "unknown",
    });

    expect(isGeocodeBatchProviderError(valid)).toBe(true);
    expect(isGeocodeBatchProviderError(new Error("plain"))).toBe(false);
    expect(isGeocodeBatchProviderError(wrongCode)).toBe(false);
    expect(isGeocodeBatchProviderError(wrongClassification)).toBe(false);
    expect(
      isGeocodeBatchProviderError({
        name: "GeocodeBatchProviderError",
        code: "geoapify_ambiguous",
        classification: "ambiguous",
      }),
    ).toBe(false);
  });
});

describe("createGeoapifyBatchProvider submitBatch validation and acceptance", () => {
  it("rejects before calling fetch when caller signal is already aborted", async () => {
    let postCount = 0;
    const fetchFn = vi.fn<typeof fetch>(async () => {
      postCount += 1;
      return makeJsonResponse({ body: { id: SECRET_BATCH_ID }, status: 202 });
    });
    const controller = new AbortController();
    controller.abort(new Error(`${SECRET_API_KEY} ${SECRET_ADDRESS}`));
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    const error = await captureRejection(
      provider.submitBatch({
        texts: [SECRET_ADDRESS],
        countryCode: "pe",
        language: "es",
        signal: controller.signal,
      }),
    );

    expect(postCount).toBe(0);
    expectSanitizedProviderError({
      error,
      classification: "not_dispatched",
      code: "geoapify_aborted",
    });
  });

  it.each([
    { label: "empty texts", texts: [] as string[] },
    {
      label: "more than 1000 texts",
      texts: Array.from({ length: MAX_GEOCODE_BATCH_SIZE + 1 }, (_, index) => {
        return `Address ${index}`;
      }),
    },
    { label: "blank text entry", texts: ["   "] },
    { label: "ASCII whitespace-only text entry", texts: ["\t\r\n\v\f "] },
    {
      label: "text exceeding 2,500 UTF-8 bytes",
      texts: [`${"é".repeat(1_250)}a`],
    },
  ])("rejects $label with zero POST requests", async ({ texts }) => {
    let postCount = 0;
    const fetchFn = vi.fn<typeof fetch>(async () => {
      postCount += 1;
      return makeJsonResponse({ body: { id: SECRET_BATCH_ID } });
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    const error = await captureRejection(
      provider.submitBatch({ texts, countryCode: "pe", language: "es" }),
    );

    expect(postCount).toBe(0);
    expectSanitizedProviderError({
      error,
      classification: "not_dispatched",
      code: "geoapify_not_dispatched",
    });
  });

  it.each([
    { countryCode: "PE", language: "es" },
    { countryCode: "per", language: "es" },
    { countryCode: "p1", language: "es" },
    { countryCode: "", language: "es" },
    { countryCode: "pe", language: "ES" },
    { countryCode: "pe", language: "es-PE" },
    { countryCode: "pe", language: "" },
  ])(
    "rejects invalid country $countryCode or language $language pre-dispatch",
    async ({ countryCode, language }) => {
      let postCount = 0;
      const fetchFn = vi.fn<typeof fetch>(async () => {
        postCount += 1;
        return makeJsonResponse({ body: { id: SECRET_BATCH_ID } });
      });
      const provider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl: BASE_URL,
        fetchFn,
      });

      const error = await captureRejection(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode,
          language,
        }),
      );

      expect(postCount).toBe(0);
      expectSanitizedProviderError({
        error,
        classification: "not_dispatched",
        code: "geoapify_not_dispatched",
      });
    },
  );

  it.each([
    {
      label: "blank API key",
      apiKey: "   ",
      baseUrl: BASE_URL,
      requestTimeoutMs: 5_000,
    },
    {
      label: "unparseable base URL",
      apiKey: SECRET_API_KEY,
      baseUrl: "not a url",
      requestTimeoutMs: 5_000,
    },
    {
      label: "non-HTTP base URL",
      apiKey: SECRET_API_KEY,
      baseUrl: "ftp://api.geoapify.test",
      requestTimeoutMs: 5_000,
    },
    {
      label: "credentialed base URL",
      apiKey: SECRET_API_KEY,
      baseUrl: "https://user:pass@api.geoapify.test",
      requestTimeoutMs: 5_000,
    },
    {
      label: "base URL with query string",
      apiKey: SECRET_API_KEY,
      baseUrl: "https://api.geoapify.test?extra=1",
      requestTimeoutMs: 5_000,
    },
    {
      label: "base URL with bare trailing question mark",
      apiKey: SECRET_API_KEY,
      baseUrl: "https://api.geoapify.test?",
      requestTimeoutMs: 5_000,
    },
    {
      label: "base URL with fragment",
      apiKey: SECRET_API_KEY,
      baseUrl: "https://api.geoapify.test#section",
      requestTimeoutMs: 5_000,
    },
    {
      label: "base URL with bare trailing hash",
      apiKey: SECRET_API_KEY,
      baseUrl: "https://api.geoapify.test#",
      requestTimeoutMs: 5_000,
    },
    {
      label: "non-positive requestTimeoutMs",
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 0,
    },
    {
      label: "NaN requestTimeoutMs",
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: Number.NaN,
    },
    {
      label: "requestTimeoutMs exceeding 32-bit timer max",
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      requestTimeoutMs: 2_147_483_648,
    },
  ])(
    "rejects $label before dispatch without leaking config values",
    async ({ apiKey, baseUrl, requestTimeoutMs }) => {
      let postCount = 0;
      const fetchFn = vi.fn<typeof fetch>(async () => {
        postCount += 1;
        return makeJsonResponse({ body: { id: SECRET_BATCH_ID } });
      });
      const provider = createGeoapifyBatchProvider({
        apiKey,
        baseUrl,
        requestTimeoutMs,
        fetchFn,
      });

      const error = await captureRejection(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "pe",
          language: "es",
        }),
      );

      expect(postCount).toBe(0);
      expectSanitizedProviderError({
        error,
        classification: "not_dispatched",
        code: "geoapify_not_dispatched",
        forbiddenSubstrings: [SECRET_API_KEY, SECRET_ADDRESS, "user:pass"],
      });
    },
  );

  it("accepts 1000 texts with path prefix, hard country filter, normal priority, and manual redirects", async () => {
    const texts = Array.from({ length: MAX_GEOCODE_BATCH_SIZE }, (_, index) => {
      return `Av. Ejemplo ${index + 1}, Lima, Peru`;
    });
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return makeJsonResponse({
        body: {
          id: SECRET_BATCH_ID,
          status: "pending",
          url: `${BASE_URL}/v1/batch/geocode/search?id=${SECRET_BATCH_ID}&apiKey=${SECRET_API_KEY}`,
        },
        status: 202,
      });
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: `${BASE_URL}/geo-proxy/prefix///`,
      fetchFn,
    });

    const result = await provider.submitBatch({
      texts,
      countryCode: "pe",
      language: "es",
    });

    expect(result).toEqual({ batchId: SECRET_BATCH_ID });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = fetchFn.mock.calls[0]!;
    const requestedUrl = new URL(String(rawUrl));
    expect(`${requestedUrl.origin}${requestedUrl.pathname}`).toBe(
      `${BASE_URL}/geo-proxy/prefix/v1/batch/geocode/search`,
    );
    expect(Object.fromEntries(requestedUrl.searchParams)).toEqual({
      apiKey: SECRET_API_KEY,
      filter: "countrycode:pe",
      lang: "es",
    });
    expect(requestedUrl.searchParams.has("priority")).toBe(false);
    expect(init?.method).toBe("POST");
    expect(init?.redirect).toBe("manual");
    expect(init?.headers).toEqual({
      "content-type": "application/json",
      accept: "application/json",
    });
    expect(init?.body).toBe(JSON.stringify(texts));
  });

  it.each([
    {
      baseUrl: "http://127.0.0.1:4123",
      expectedPath: "http://127.0.0.1:4123/v1/batch/geocode/search",
      status: 200,
      id: "x",
    },
    {
      baseUrl: `${BASE_URL}/`,
      expectedPath: `${BASE_URL}/v1/batch/geocode/search`,
      status: 202,
      id: "a".repeat(256),
    },
  ])(
    "accepts HTTP $status with opaque ID length bounds against $baseUrl",
    async ({ baseUrl, expectedPath, status, id }) => {
      const fetchFn = vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({ body: { id }, status });
      });
      const provider = createGeoapifyBatchProvider({
        apiKey: SECRET_API_KEY,
        baseUrl,
        fetchFn,
      });

      await expect(
        provider.submitBatch({
          texts: [SECRET_ADDRESS],
          countryCode: "us",
          language: "en",
        }),
      ).resolves.toEqual({ batchId: id });
      const requestedUrl = new URL(String(fetchFn.mock.calls[0]![0]));
      expect(`${requestedUrl.origin}${requestedUrl.pathname}`).toBe(
        expectedPath,
      );
    },
  );

  it("accepts non-breaking space U+00A0 as non-blank submit text", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return makeJsonResponse({ body: { id: SECRET_BATCH_ID }, status: 202 });
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    await expect(
      provider.submitBatch({
        texts: ["\u00A0"],
        countryCode: "pe",
        language: "es",
      }),
    ).resolves.toEqual({ batchId: SECRET_BATCH_ID });
    expect(fetchFn.mock.calls[0]?.[1]?.body).toBe(JSON.stringify(["\u00A0"]));
  });

  it("accepts a 2,500-byte multibyte lookup text", async () => {
    const exactMaxText = "é".repeat(1_250);
    expect(new TextEncoder().encode(exactMaxText).byteLength).toBe(2_500);
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return makeJsonResponse({ body: { id: SECRET_BATCH_ID }, status: 202 });
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    await expect(
      provider.submitBatch({
        texts: [exactMaxText],
        countryCode: "pe",
        language: "es",
      }),
    ).resolves.toEqual({ batchId: SECRET_BATCH_ID });
    expect(fetchFn.mock.calls[0]?.[1]?.body).toBe(
      JSON.stringify([exactMaxText]),
    );
  });
});
