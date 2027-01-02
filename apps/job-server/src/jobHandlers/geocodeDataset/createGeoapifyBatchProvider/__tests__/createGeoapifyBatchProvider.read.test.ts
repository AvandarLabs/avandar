import {
  BASE_URL,
  captureRejection,
  expectSanitizedProviderError,
  makeJsonResponse,
  SECRET_ADDRESS,
  SECRET_API_KEY,
  SECRET_BATCH_ID,
} from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/__tests__/createGeoapifyBatchProvider.fixtures";
import { createGeoapifyBatchProvider } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { describe, expect, it, vi } from "vitest";

describe("createGeoapifyBatchProvider readBatch validation and mapping", () => {
  it("rejects before calling fetch when caller signal is already aborted", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const controller = new AbortController();
    controller.abort(new Error(SECRET_API_KEY));
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    const error = await captureRejection(
      provider.readBatch({
        batchId: SECRET_BATCH_ID,
        signal: controller.signal,
      }),
    );

    expect(fetchFn).not.toHaveBeenCalled();
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_aborted",
    });
  });

  it.each([
    "",
    "   ",
    " padded ",
    "has space",
    `${BASE_URL}/v1/batch?id=1`,
    "https:batch",
    "batch/1",
    "batch?a=1",
    "batch#1",
    "batch\\1",
    "batch-perú",
    "b".repeat(257),
  ])("rejects invalid batchId %j before calling fetch", async (batchId) => {
    const fetchFn = vi.fn<typeof fetch>();
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    const error = await captureRejection(provider.readBatch({ batchId }));

    expect(fetchFn).not.toHaveBeenCalled();
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_not_dispatched",
      forbiddenSubstrings: [SECRET_API_KEY, BASE_URL, "batch/1"],
    });
  });

  it("rejects blank API key or invalid baseUrl before calling fetch", async () => {
    const fetchFn = vi.fn<typeof fetch>();
    const blankKeyProvider = createGeoapifyBatchProvider({
      apiKey: " ",
      baseUrl: BASE_URL,
      fetchFn,
    });
    const badUrlProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: "https://user:pass@api.geoapify.test",
      fetchFn,
    });

    const keyError = await captureRejection(
      blankKeyProvider.readBatch({ batchId: SECRET_BATCH_ID }),
    );
    const urlError = await captureRejection(
      badUrlProvider.readBatch({ batchId: SECRET_BATCH_ID }),
    );

    expect(fetchFn).not.toHaveBeenCalled();
    expectSanitizedProviderError({
      error: keyError,
      classification: "read_failed",
      code: "geoapify_not_dispatched",
    });
    expectSanitizedProviderError({
      error: urlError,
      classification: "read_failed",
      code: "geoapify_not_dispatched",
      forbiddenSubstrings: [SECRET_API_KEY, "user:pass"],
    });
  });

  it("issues a GET request with id, format=json, apiKey, and manual redirects", async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return makeJsonResponse({ body: { status: "pending" }, status: 202 });
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: `${BASE_URL}/prefix/`,
      fetchFn,
    });

    const result = await provider.readBatch({ batchId: SECRET_BATCH_ID });

    expect(result).toBeUndefined();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [rawUrl, init] = fetchFn.mock.calls[0]!;
    const requestedUrl = new URL(String(rawUrl));
    expect(`${requestedUrl.origin}${requestedUrl.pathname}`).toBe(
      `${BASE_URL}/prefix/v1/batch/geocode/search`,
    );
    expect(Object.fromEntries(requestedUrl.searchParams)).toEqual({
      id: SECRET_BATCH_ID,
      format: "json",
      apiKey: SECRET_API_KEY,
    });
    expect(init?.method).toBe("GET");
    expect(init?.redirect).toBe("manual");
    expect(init?.headers).toEqual({ accept: "application/json" });
  });

  it("percent-encodes allowed special characters in the raw id query parameter", async () => {
    const specialBatchId = "batch+123&part=2";
    const fetchFn = vi.fn<typeof fetch>(async () => {
      return makeJsonResponse({ body: { status: "pending" }, status: 202 });
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    await expect(
      provider.readBatch({ batchId: specialBatchId }),
    ).resolves.toBeUndefined();
    const rawUrl = String(fetchFn.mock.calls[0]![0]);
    const requestedUrl = new URL(rawUrl);
    expect(requestedUrl.search).toContain("id=batch%2B123%26part%3D2&");
    expect(requestedUrl.searchParams.get("id")).toBe(specialBatchId);
  });

  it("returns undefined for validated 202 and 200 pending payloads", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeJsonResponse({
          body: { id: SECRET_BATCH_ID, status: "pending", url: BASE_URL },
          status: 202,
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse({ body: { status: "pending" }, status: 200 }),
      );
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn,
    });

    await expect(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    ).resolves.toBeUndefined();
    await expect(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    ).resolves.toBeUndefined();
  });

  it("maps flat 200 matches and omits invalid optional metadata while preserving echoed text", async () => {
    const maxType = "a".repeat(64);
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({
          body: [
            {
              query: { text: SECRET_ADDRESS },
              lat: -90,
              lon: -180,
              formatted: "Lima, Peru",
              result_type: maxType,
              rank: { confidence: 0 },
            },
            {
              query: { text: "Unexpected Echoed Street, Cusco" },
              lat: 90,
              lon: 180,
              formatted: "   ",
              result_type: "a".repeat(65),
              rank: { confidence: 1.5 },
            },
          ],
          status: 200,
        });
      }),
    });

    await expect(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    ).resolves.toEqual([
      {
        text: SECRET_ADDRESS,
        isFound: true,
        latitude: -90,
        longitude: -180,
        label: "Lima, Peru",
        confidence: 0,
        resultType: maxType,
      },
      {
        text: "Unexpected Echoed Street, Cusco",
        isFound: true,
        latitude: 90,
        longitude: 180,
        label: undefined,
        confidence: undefined,
        resultType: undefined,
      },
    ]);
  });

  it("maps wrapped candidate lists to the top valid candidate", async () => {
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({
          body: [
            {
              query: { text: "Av. Arequipa 100, Lima" },
              results: [
                {
                  lat: -12.0701,
                  lon: -77.0365,
                  formatted: "Av. Arequipa 100, Lima",
                  result_type: "building",
                  rank: { confidence: 1 },
                },
                {
                  lat: -12.08,
                  lon: -77.04,
                  formatted: "Lima",
                  result_type: "city",
                  rank: { confidence: 0.5 },
                },
              ],
            },
          ],
          status: 200,
        });
      }),
    });

    await expect(
      provider.readBatch({ batchId: SECRET_BATCH_ID }),
    ).resolves.toEqual([
      {
        text: "Av. Arequipa 100, Lima",
        isFound: true,
        latitude: -12.0701,
        longitude: -77.0365,
        label: "Av. Arequipa 100, Lima",
        confidence: 1,
        resultType: "building",
      },
    ]);
  });

  it("accepts non-breaking space U+00A0 as correlated query.text and rejects ASCII blanks", async () => {
    const nbspProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({
          body: [{ query: { text: "\u00A0" }, lat: -12.04, lon: -77.04 }],
          status: 200,
        });
      }),
    });

    await expect(
      nbspProvider.readBatch({ batchId: SECRET_BATCH_ID }),
    ).resolves.toEqual([
      {
        text: "\u00A0",
        isFound: true,
        latitude: -12.04,
        longitude: -77.04,
        label: undefined,
        confidence: undefined,
        resultType: undefined,
      },
    ]);

    const blankProvider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({
          body: [{ query: { text: "\t\r\n\v\f " }, lat: -12.04, lon: -77.04 }],
          status: 200,
        });
      }),
    });

    const error = await captureRejection(
      blankProvider.readBatch({ batchId: SECRET_BATCH_ID }),
    );
    expectSanitizedProviderError({
      error,
      classification: "read_failed",
      code: "geoapify_invalid_response",
    });
  });

  it("returns 1,000 items including the first and last under default response byte limits", async () => {
    const items = Array.from({ length: 1_000 }, (_, index) => {
      return {
        query: { text: `Av. Ejemplo ${index + 1}, Lima, Peru` },
        lat: -12.04,
        lon: -77.04,
        formatted: `Av. Ejemplo ${index + 1}, Lima, Peru`,
        result_type: "building",
        rank: { confidence: 0.9 },
      };
    });
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({ body: items, status: 200 });
      }),
    });

    const parsed = await provider.readBatch({ batchId: SECRET_BATCH_ID });

    expect(parsed).toHaveLength(1_000);
    expect(parsed?.[0]).toMatchObject({
      text: "Av. Ejemplo 1, Lima, Peru",
      isFound: true,
    });
    expect(parsed?.[999]).toMatchObject({
      text: "Av. Ejemplo 1000, Lima, Peru",
      isFound: true,
    });
  });

  it("accepts wrapped candidates with omitted, ok, and found statuses", async () => {
    const provider = createGeoapifyBatchProvider({
      apiKey: SECRET_API_KEY,
      baseUrl: BASE_URL,
      fetchFn: vi.fn<typeof fetch>(async () => {
        return makeJsonResponse({
          body: [
            {
              query: { text: "Area Omitted" },
              results: [
                { lat: -12.04, lon: -77.04 },
                { lat: -12.05, lon: -77.05, status: "ok" },
                { lat: -12.06, lon: -77.06, status: "found" },
              ],
            },
            {
              query: { text: "Area Ok" },
              results: [{ lat: -12.07, lon: -77.07, status: "ok" }],
            },
            {
              query: { text: "Area Found" },
              results: [{ lat: -12.08, lon: -77.08, status: "found" }],
            },
          ],
          status: 200,
        });
      }),
    });

    const parsed = await provider.readBatch({ batchId: SECRET_BATCH_ID });

    expect(parsed).toMatchObject([
      { text: "Area Omitted", isFound: true, latitude: -12.04 },
      { text: "Area Ok", isFound: true, latitude: -12.07 },
      { text: "Area Found", isFound: true, latitude: -12.08 },
    ]);
  });
});
