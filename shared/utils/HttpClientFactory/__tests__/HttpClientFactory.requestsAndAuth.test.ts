import { describe, expect, it, vi } from "vitest";
import {
  BASE_URL,
  createTestHttpClient,
  getRequestedHeaders,
  getRequestedUrl,
  makeBytesResponse,
  makeChunkedResponse,
  makeJsonResponse,
  PRESIGNED_URL,
} from "$/utils/HttpClientFactory/__tests__/HttpClientFactory.fixtures.ts";
import type { FetchLike } from "$/utils/HttpClientFactory/HttpClientFactory.types.ts";

describe("HttpClient: URLs and bodies", () => {
  it("get returns the parsed JSON body", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({ success: true });
    });
    expect(await createTestHttpClient(fetchImpl).get(`${BASE_URL}/x`)).toEqual({
      success: true,
    });
  });

  it("resolves a relative URL against baseUrl", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, { baseUrl: BASE_URL }).get(
      "/api/items",
    );
    expect(getRequestedUrl(fetchImpl)).toBe(`${BASE_URL}/api/items`);
  });

  it("sends an absolute URL to its own host, ignoring baseUrl", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, { baseUrl: BASE_URL }).get(
      "https://other.example.com/data",
    );
    expect(getRequestedUrl(fetchImpl)).toBe("https://other.example.com/data");
  });

  it("adds query parameters and leaves out undefined ones", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, { baseUrl: BASE_URL }).get(
      "/search",
      {
        query: { q: "measles", limit: 10, cursor: undefined },
      },
    );
    expect(getRequestedUrl(fetchImpl)).toBe(
      `${BASE_URL}/search?q=measles&limit=10`,
    );
  });

  it("post sends its body JSON-encoded with a JSON content type", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl).post(`${BASE_URL}/items`, {
      body: { name: "a" },
    });
    const init = vi.mocked(fetchImpl).mock.calls[0]?.[1];
    expect([
      init?.body,
      getRequestedHeaders(fetchImpl).get("content-type"),
    ]).toEqual(['{"name":"a"}', "application/json"]);
  });

  it("delete returns undefined for a 204 response", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return new Response(null, { status: 204 });
    });
    expect(
      await createTestHttpClient(fetchImpl).delete(`${BASE_URL}/items/1`),
    ).toBe(undefined);
  });

  it("raises an HttpClientError naming the status on a non-2xx response", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return new Response("nope", { status: 403 });
    });
    await expect(
      createTestHttpClient(fetchImpl).get(`${BASE_URL}/x`),
    ).rejects.toThrow(/status 403/);
  });

  it("refuses a JSON body over the size limit", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeChunkedResponse(new Uint8Array(3000), 500);
    });
    await expect(
      createTestHttpClient(fetchImpl).get(`${BASE_URL}/x`),
    ).rejects.toThrow(/exceeded the 1000 byte limit/);
  });
});

describe("HttpClient: auth", () => {
  it("sends a bearer token to baseUrl's origin", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "bearer", token: "t0k" },
    }).get("/x");
    expect(getRequestedHeaders(fetchImpl).get("authorization")).toBe(
      "Bearer t0k",
    );
  });

  it("sends an API key header to baseUrl's origin", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "apiKeyHeader", headerName: "X-App-Token", apiKey: "k" },
    }).get("/x");
    expect(getRequestedHeaders(fetchImpl).get("x-app-token")).toBe("k");
  });

  it("adds an API key query parameter for baseUrl's origin", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "apiKeyQuery", paramName: "api_key", apiKey: "k" },
    }).get("/x");
    expect(getRequestedUrl(fetchImpl)).toBe(`${BASE_URL}/x?api_key=k`);
  });

  it("sends no credentials to another origin", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "bearer", token: "t0k" },
    }).get("https://other.example.com/x");
    expect(getRequestedHeaders(fetchImpl).has("authorization")).toBe(false);
  });

  it("drops credentials when baseUrl's origin redirects to another origin", async () => {
    const fetchImpl: FetchLike = vi.fn(async (url: string) => {
      return url.startsWith(BASE_URL)
        ? new Response(null, {
            status: 302,
            headers: { location: PRESIGNED_URL },
          })
        : makeBytesResponse(new Uint8Array([1]));
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "bearer", token: "t0k" },
    }).getBytes("/download");
    expect(getRequestedHeaders(fetchImpl, 1).has("authorization")).toBe(false);
  });

  it("keeps credentials across a redirect within baseUrl's origin", async () => {
    const fetchImpl: FetchLike = vi.fn(async (url: string) => {
      return url.endsWith("/old")
        ? new Response(null, { status: 301, headers: { location: "/new" } })
        : makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "bearer", token: "t0k" },
    }).get("/old");
    expect(getRequestedHeaders(fetchImpl, 1).get("authorization")).toBe(
      "Bearer t0k",
    );
  });

  it("sends the GET that follows a 303 after a POST with no body and no content type", async () => {
    const fetchImpl: FetchLike = vi.fn(async (url: string) => {
      return url.includes("/submit")
        ? new Response(null, { status: 303, headers: { location: "/done" } })
        : makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, {
      baseUrl: BASE_URL,
      auth: { type: "bearer", token: "t0k" },
    }).post("/submit", { body: { name: "a" } });
    const followUpInit = vi.mocked(fetchImpl).mock.calls[1]?.[1];
    expect(followUpInit?.method).toBe("GET");
    expect(followUpInit?.body).toBeUndefined();
    expect(getRequestedHeaders(fetchImpl, 1).has("content-type")).toBe(false);
  });

  it("throws when created with auth but no baseUrl", () => {
    const fetchImpl: FetchLike = vi.fn();
    expect(() => {
      createTestHttpClient(fetchImpl, {
        auth: { type: "bearer", token: "t0k" },
      });
    }).toThrow(/auth but no baseUrl/);
  });
});

describe("HttpClient: state changes", () => {
  it("a client derived with setBaseUrl sends relative URLs to the new base", async () => {
    const fetchImpl: FetchLike = vi.fn(async () => {
      return makeJsonResponse({});
    });
    await createTestHttpClient(fetchImpl, { baseUrl: BASE_URL })
      .setBaseUrl("https://next.example.org")
      .get("/x");
    expect(getRequestedUrl(fetchImpl)).toBe("https://next.example.org/x");
  });
});
