import { randomUUID } from "node:crypto";
import http from "node:http";
import { makeStubBatchRowFromText } from "./stubMatchHelpers";
import type { AddressInfo } from "node:net";

const BATCH_PATH = "/v1/batch/geocode/search";

/** A loopback stand-in for Geoapify's batch geocoding. */
export type GeoapifyStub = Readonly<{
  /** The `GEOAPIFY_BASE_URL` that reaches it. */
  baseUrl: string;

  /** The API key it accepts. Not a real key. */
  apiKey: string;

  /** The texts of each accepted batch, in order. */
  submittedBatches: ReadonlyArray<readonly string[]>;

  /** Requests it did not understand. A passing run has none. */
  rejectedRequests: readonly string[];
  close: () => Promise<void>;
}>;

type StubState = {
  apiKey: string;
  batches: Map<string, readonly string[]>;
  rejected: string[];
};

function _sendJson(
  options: Readonly<{
    response: http.ServerResponse;
    status: number;
    body: unknown;
  }>,
): void {
  const { response } = options;
  response.writeHead(options.status, { "content-type": "application/json" });
  response.end(JSON.stringify(options.body));
}

async function _readBody(request: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function _submit(
  options: Readonly<{
    state: StubState;
    url: URL;
    request: http.IncomingMessage;
    response: http.ServerResponse;
  }>,
): Promise<void> {
  const { request, response, state, url } = options;
  const texts: unknown = JSON.parse(await _readBody(request));
  const isExpected =
    url.searchParams.get("filter") === "countrycode:es" &&
    url.searchParams.get("lang") === "en" &&
    Array.isArray(texts) &&
    texts.every((text) => {
      return typeof text === "string";
    });
  if (!isExpected) {
    throw new Error("Unexpected batch submission");
  }
  const id = randomUUID().replaceAll("-", "");
  state.batches.set(id, texts);
  _sendJson({ response, status: 202, body: { id, status: "pending" } });
}

async function _handle(
  options: Readonly<{
    state: StubState;
    request: http.IncomingMessage;
    response: http.ServerResponse;
  }>,
): Promise<void> {
  const { request, response, state } = options;
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  const isBatch =
    url.pathname === BATCH_PATH &&
    url.searchParams.get("apiKey") === state.apiKey;
  if (isBatch && request.method === "POST") {
    await _submit({ state, url, request, response });
    return;
  }
  const texts = state.batches.get(url.searchParams.get("id") ?? "");
  const isRead =
    request.method === "GET" && url.searchParams.get("format") === "json";
  if (!isBatch || !isRead || texts === undefined) {
    throw new Error("Unexpected request");
  }
  _sendJson({
    response,
    status: 200,
    body: texts.map(makeStubBatchRowFromText),
  });
}

function _createServer(state: StubState): http.Server {
  return http.createServer((request, response) => {
    _handle({ state, request, response }).catch(() => {
      // The method only: a URL or body can hold an address or the key.
      state.rejected.push(request.method ?? "unknown");
      _sendJson({ response, status: 500, body: { error: "unexpected" } });
    });
  });
}

/** Starts the stand-in on a free loopback port. */
export async function startGeoapifyStub(): Promise<GeoapifyStub> {
  const state: StubState = {
    apiKey: `e2e-stub-${randomUUID()}`,
    batches: new Map(),
    rejected: [],
  };
  const server = _createServer(state);
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    apiKey: state.apiKey,
    get submittedBatches() {
      return [...state.batches.values()];
    },
    rejectedRequests: state.rejected,
    close: () => {
      return new Promise((resolve) => {
        server.close(() => {
          resolve();
        });
        server.closeAllConnections();
      });
    },
  };
}
