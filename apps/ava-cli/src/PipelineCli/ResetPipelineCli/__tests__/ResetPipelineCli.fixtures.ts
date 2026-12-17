/** Shared PostgREST stub and helpers for `ResetPipelineCli` tests. */

import { Acclimate } from "@avandar/acclimate";
import { vi } from "vitest";

/** Local Supabase URL used in reset CLI tests. */
export const API_URL = "http://127.0.0.1:54321";

/** PostgREST path for the scope-prune RPC. */
export const PRUNE_RPC = "rpc/rpc_data_catalog_listings__prune_pipeline_scope";

/** Workspace open-data dataset reference row returned by PostgREST. */
export type InUseRow = Readonly<{
  catalog_listing_id: string;
  dataset_id: string;
  workspace_id: string;
}>;

/** Counts returned by the scope-prune RPC. */
export type PruneCounts = Readonly<{
  listings_deleted: number;
  listings_kept_in_use: number;
  listings_detached: number;
  checkpoints_deleted: number;
}>;

/** Zero-count prune response fixture. */
export const NO_PRUNE: PruneCounts = {
  /** Listings deleted used by the reset pipeline CLI test assertions. */
  listings_deleted: 0,
  /** Listings kept in use used by the reset pipeline CLI test assertions. */
  listings_kept_in_use: 0,
  /** Listings detached used by the reset pipeline CLI test assertions. */
  listings_detached: 0,
  /** Checkpoints deleted used by the reset pipeline CLI test assertions. */
  checkpoints_deleted: 0,
};

/** Default in-use dataset fixture row. */
export const IN_USE_ROW: InUseRow = {
  /** Catalog listing ID used by the reset pipeline CLI test assertions. */
  catalog_listing_id: "listing-1",
  /** Dataset ID used by the reset pipeline CLI test assertions. */
  dataset_id: "dataset-1",
  /** Workspace ID used by the reset pipeline CLI test assertions. */
  workspace_id: "workspace-1",
};

/** Recorded PostgREST HTTP request captured by `mockPostgrest`. */
export type RecordedRequest = Readonly<{
  method: string;
  table: string;
  params: URLSearchParams;
  body: unknown;
}>;

/** Configuration options for `mockPostgrest`. */
export type MockPostgrestOptions = Readonly<{
  listingCount: number;
  checkpointCount?: number;
  inUseRows?: readonly InUseRow[];
  pruneCounts?: PruneCounts;
  executionRpcStatus?: number;
  isFailing?: (request: RecordedRequest) => boolean;
}>;

function _buildPostgrestResponse({
  options,
  request,
}: Readonly<{
  options: MockPostgrestOptions;
  request: RecordedRequest;
}>): Response {
  if (options.isFailing?.(request) === true) {
    return new Response("boom", { status: 500 });
  }
  const count =
    request.table === "pipeline_scope_checkpoints"
      ? (options.checkpointCount ?? 0)
      : options.listingCount;
  if (request.method === "HEAD") {
    return new Response(null, {
      status: 200,
      headers: { "content-range": `*/${count}` },
    });
  }
  if (
    options.executionRpcStatus !== undefined &&
    request.table.startsWith("rpc/rpc_pipeline_executions__")
  ) {
    return new Response("no such function", {
      status: options.executionRpcStatus,
    });
  }
  if (request.method === "POST") {
    return new Response(JSON.stringify([options.pruneCounts ?? NO_PRUNE]));
  }
  if (request.method === "GET") {
    return new Response(JSON.stringify(options.inUseRows ?? []));
  }
  return new Response(null, {
    status: 204,
    headers: { "content-range": `*/${count}` },
  });
}

/** Stubs global `fetch` as a minimal PostgREST server and records requests. */
export function mockPostgrest(
  options: MockPostgrestOptions,
): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: { method?: string; body?: string }) => {
      const url = new URL(input);
      const request: RecordedRequest = {
        method: init?.method ?? "GET",
        table: url.pathname.replace("/rest/v1/", ""),
        params: url.searchParams,
        body: init?.body === undefined ? undefined : JSON.parse(init.body),
      };
      requests.push(request);
      return _buildPostgrestResponse({ options, request });
    }),
  );
  return requests;
}

/** Filters recorded requests to HTTP DELETE calls. */
export function getDeletes(
  requests: readonly RecordedRequest[],
): RecordedRequest[] {
  return requests.filter((request) => {
    return request.method === "DELETE";
  });
}

/** Filters recorded requests to prune-scope RPC calls. */
export function getPruneCalls(
  requests: readonly RecordedRequest[],
): RecordedRequest[] {
  return requests.filter((request) => {
    return request.table === PRUNE_RPC;
  });
}

/** Filters recorded requests to listing/checkpoint mutations. */
export function getCatalogChanges(
  requests: readonly RecordedRequest[],
): RecordedRequest[] {
  return requests.filter((request) => {
    return request.method === "DELETE" || request.table === PRUNE_RPC;
  });
}

/** Finds the request body sent to a pipeline execution RPC step. */
export function getExecutionBody(
  requests: readonly RecordedRequest[],
  step: "start" | "finish",
): Record<string, unknown> | undefined {
  return requests.find((request) => {
    return request.table === `rpc/rpc_pipeline_executions__${step}`;
  })?.body as Record<string, unknown> | undefined;
}

/** Joins every argument recorded by the `Acclimate.log` spy. */
export function getCombinedLogs(): string {
  const logCalls = (Acclimate.log as unknown as { mock: { calls: unknown[] } })
    .mock.calls;
  return logCalls.flat().join("\n");
}
