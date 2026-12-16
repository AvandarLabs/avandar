import { describe, expect, it, vi } from "vitest";
import {
  BASE_URL,
  createTestHttpClient,
  makeBytesResponse,
  makeChunkedResponse,
  makeJsonResponse,
} from "$/utils/HttpClientFactory/__tests__/HttpClientFactory.fixtures.ts";
import type {
  FetchLike,
  HttpMiddleware,
} from "$/utils/HttpClientFactory/HttpClientFactory.types.ts";

describe("HttpClient: middlewares", () => {
  it("runs middlewares with the first one outermost", async () => {
    const order: string[] = [];
    const record = (label: string): HttpMiddleware => {
      return async (request, sendNext) => {
        order.push(`${label}:before`);
        const response = await sendNext(request);
        order.push(`${label}:after`);
        return response;
      };
    };
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      middlewares: [record("outer"), record("inner")],
    }).get(`${BASE_URL}/x`);
    expect(order).toEqual([
      "outer:before",
      "inner:before",
      "inner:after",
      "outer:after",
    ]);
  });

  it("never shows a middleware the request's credentials", async () => {
    let seenAuthorization: string | null = "unset";
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "bearer", token: "t0k" },
      middlewares: [
        (request, sendNext) => {
          seenAuthorization = request.headers.get("authorization");
          return sendNext(request);
        },
      ],
    }).get("/x");
    expect(seenAuthorization).toBe(null);
  });
});

describe("HttpClient: getBytes", () => {
  it("returns the body bytes", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeBytesResponse(new Uint8Array([1, 2, 3]));
    });
    const bytes = await createTestHttpClient(fetchImpl).getBytes(
      `${BASE_URL}/f`,
    );
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
  });

  it("lets fetch follow redirects, since a CKAN download answers with one", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeBytesResponse(new Uint8Array([1]));
    });
    await createTestHttpClient(fetchImpl).getBytes(`${BASE_URL}/f`);
    expect(vi.mocked(fetchImpl).mock.calls[0]?.[1]?.redirect).toBe("follow");
  });

  it("refuses a body whose declared length is over the limit", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeBytesResponse(new Uint8Array([1, 2, 3]), {
        declaredLength: "5000",
      });
    });
    await expect(
      createTestHttpClient(fetchImpl).getBytes(`${BASE_URL}/f`),
    ).rejects.toThrow(/5000 bytes, above the 1000 byte limit/);
  });

  // The declared length is a claim, not a fact, so the read is guarded too.
  it("refuses a body that exceeds the limit while streaming, despite a small declared length", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      const response = makeChunkedResponse(new Uint8Array(3000), 500);
      response.headers.set("content-length", "10");
      return response;
    });
    await expect(
      createTestHttpClient(fetchImpl).getBytes(`${BASE_URL}/f`),
    ).rejects.toThrow(/exceeded the 1000 byte limit/);
  });

  it("refuses an undeclared body that exceeds the limit", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeChunkedResponse(new Uint8Array(3000), 500);
    });
    await expect(
      createTestHttpClient(fetchImpl).getBytes(`${BASE_URL}/f`),
    ).rejects.toThrow(/exceeded the 1000 byte limit/);
  });

  it("reassembles a chunked body in order", async () => {
    const source = new Uint8Array([10, 20, 30, 40, 50, 60, 70]);
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeChunkedResponse(source, 3);
    });
    const bytes = await createTestHttpClient(fetchImpl).getBytes(
      `${BASE_URL}/f`,
    );
    expect(Array.from(bytes)).toEqual(Array.from(source));
  });

  it("accepts a body exactly at the limit", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeChunkedResponse(new Uint8Array(1000), 250);
    });
    const bytes = await createTestHttpClient(fetchImpl).getBytes(
      `${BASE_URL}/f`,
    );
    expect(bytes.byteLength).toBe(1000);
  });

  it("returns empty bytes for a body-less response", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return new Response(null, { status: 200 });
    });
    const bytes = await createTestHttpClient(fetchImpl).getBytes(
      `${BASE_URL}/f`,
    );
    expect(bytes.byteLength).toBe(0);
  });

  // After redirects `response.url` is the presigned object-store URL, which
  // is a credential. No message raised here may repeat it.
  it("names no presigned URL when it refuses an oversized body", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeBytesResponse(new Uint8Array([1]), { declaredLength: "5000" });
    });
    const error = await createTestHttpClient(fetchImpl)
      .getBytes(`${BASE_URL}/f`)
      .catch((caught: unknown) => {
        return caught;
      });
    expect((error as Error).message).not.toMatch(/Signature|amazonaws/);
  });

  it("raises an HttpClientError naming the status on a non-2xx response", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeBytesResponse(new Uint8Array([1]), { status: 502 });
    });
    await expect(
      createTestHttpClient(fetchImpl).getBytes(`${BASE_URL}/f`),
    ).rejects.toThrow(/status 502/);
  });
});

describe("HttpClient: network failures", () => {
  it("names no URL or API key when fetch rejects before a response", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      throw new TypeError(
        "error sending request for url (https://api.example.org/x?api_key=SECRET)",
      );
    });
    const error = await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "apiKeyQuery", paramName: "api_key", apiKey: "SECRET" },
    })
      .get("/x")
      .catch((caught: unknown) => {
        return caught;
      });
    expect((error as Error).message).not.toMatch(/SECRET|api\.example\.org/);
  });

  it("rethrows an abort unchanged", async () => {
    const abortError = new DOMException("aborted", "AbortError");
    const fetchImpl: FetchLike = vi.fn(async () => {
      throw abortError;
    });
    await expect(
      createTestHttpClient(fetchImpl).get(`${BASE_URL}/x`),
    ).rejects.toBe(abortError);
  });
});
