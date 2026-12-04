import { vi } from "vitest";
import { HttpClientFactory } from "$/utils/HttpClientFactory/HttpClientFactory.ts";
import type {
  FetchLike,
  HttpClient,
  HttpClientState,
} from "$/utils/HttpClientFactory/HttpClientFactory.types.ts";

/** Base URL shared across HttpClient unit tests. */
export const BASE_URL = "https://api.example.org";

/** A presigned redirect target, which must never reach a message or a log. */
export const PRESIGNED_URL =
  "https://s3.us-east-1.amazonaws.com/hdx/x.csv?Signature=SECRET";

/** Builds a JSON Response for HttpClient tests. */
export function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

/** Builds a raw-bytes Response carrying a presigned final URL. */
export function makeBytesResponse(
  bytes: Uint8Array,
  options: Readonly<{ declaredLength?: string; status?: number }> = {},
): Response {
  const headers = new Headers();
  if (options.declaredLength !== undefined) {
    headers.set("content-length", options.declaredLength);
  }
  const response = new Response(bytes as BodyInit, {
    status: options.status ?? 200,
    headers,
  });
  // `fetch` reports the final URL after redirects, so this carries the
  // presigned one exactly as a real response would.
  Object.defineProperty(response, "url", { value: PRESIGNED_URL });
  return response;
}

/** Streams `bytes` in small chunks, so the size guard sees more than one. */
export function makeChunkedResponse(
  bytes: Uint8Array,
  chunkSize: number,
): Response {
  const chunkCount = Math.ceil(bytes.byteLength / chunkSize);
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      Array.from({ length: chunkCount }, (_, idx) => {
        return bytes.subarray(idx * chunkSize, (idx + 1) * chunkSize);
      }).forEach((chunk) => {
        controller.enqueue(chunk);
      });
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
}

/** Creates an HttpClient wired to a mocked `fetchImpl`. */
export function createTestHttpClient(
  fetchImpl: FetchLike,
  state: Readonly<Partial<HttpClientState>> = {},
): HttpClient {
  return HttpClientFactory.create("TestHttpClient", {
    state: { maxResponseBytes: 1000, fetchImpl, ...state },
  });
}

/** Reads the URL passed to the `callIndex`-th mocked fetch invocation. */
export function getRequestedUrl(fetchImpl: FetchLike, callIndex = 0): string {
  return String(vi.mocked(fetchImpl).mock.calls[callIndex]?.[0]);
}

/** Reads the Headers passed to the `callIndex`-th mocked fetch invocation. */
export function getRequestedHeaders(
  fetchImpl: FetchLike,
  callIndex = 0,
): Headers {
  return new Headers(vi.mocked(fetchImpl).mock.calls[callIndex]?.[1]?.headers);
}
