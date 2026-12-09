/** Shared RPC mocks and helpers for `PruneRetiredScopesCli` tests. */

import { Acclimate } from "@avandar/acclimate";
import { vi } from "vitest";

/** Local Supabase URL used in prune CLI tests. */
export const API_URL = "http://127.0.0.1:54321";

/** PostgREST path for the prune RPC. */
export const PRUNE_RPC = "rpc/rpc_data_catalog_listings__prune_pipeline_scope";

/** PostgREST path for the list-scopes RPC. */
export const LIST_RPC = "rpc/rpc_data_catalog_listings__list_pipeline_scopes";

/** Recorded PostgREST RPC request made during a test run. */
export type RecordedPost = Readonly<{ table: string; body: unknown }>;

/** Counts returned by the scope-prune RPC. */
export type PruneCounts = Readonly<{
  listings_deleted: number;
  listings_kept_in_use: number;
  listings_detached: number;
  checkpoints_deleted: number;
}>;

/** Default counts returned by `mockScopeRpcs` for a pruned scope. */
export const DEFAULT_COUNTS: PruneCounts = {
  /** Listings deleted used by the prune retired scopes CLI test assertions. */
  listings_deleted: 2,
  /**
   * Listings kept in use used by the prune retired scopes CLI test assertions.
   */
  listings_kept_in_use: 0,
  /** Listings detached used by the prune retired scopes CLI test assertions. */
  listings_detached: 1,
  /**
   * Checkpoints deleted used by the prune retired scopes CLI test assertions.
   */
  checkpoints_deleted: 1,
};

/** Counts for a retired scope whose listings workspaces all still use. */
export const IN_USE_ONLY_COUNTS: PruneCounts = {
  /** Listings deleted used by the prune retired scopes CLI test assertions. */
  listings_deleted: 0,
  /**
   * Listings kept in use used by the prune retired scopes CLI test assertions.
   */
  listings_kept_in_use: 4,
  /** Listings detached used by the prune retired scopes CLI test assertions. */
  listings_detached: 0,
  /**
   * Checkpoints deleted used by the prune retired scopes CLI test assertions.
   */
  checkpoints_deleted: 0,
};

/** Primary retired scope fixture. */
export const RETIRED = {
  /** Drive key used by the prune retired scopes CLI test assertions. */
  drive_key: "https://data.humdata.org",
  /** Scope key used by the prune retired scopes CLI test assertions. */
  scope_key: "format:parquet",
};

/** Secondary retired scope fixture on another drive. */
export const OTHER_RETIRED = {
  /** Drive key used by the prune retired scopes CLI test assertions. */
  drive_key: "https://retired.invalid",
  /** Scope key used by the prune retired scopes CLI test assertions. */
  scope_key: "all",
};

/** Active live scope fixture. */
export const LIVE = {
  /** Drive key used by the prune retired scopes CLI test assertions. */
  drive_key: "https://data.humdata.org",
  /** Scope key used by the prune retired scopes CLI test assertions. */
  scope_key: "format:csv",
};

/** Stubs `fetch` for the list and prune scope RPCs. */
export function mockScopeRpcs(
  storedScopes: ReadonlyArray<
    Readonly<{ drive_key: string; scope_key: string }>
  >,
  countsByScope: Readonly<Record<string, PruneCounts>> = {},
): RecordedPost[] {
  const posts: RecordedPost[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: { body?: string }) => {
      const table = new URL(input).pathname.replace("/rest/v1/", "");
      const body = JSON.parse(init?.body ?? "null") as {
        p_scope_key?: string;
      } | null;
      posts.push({ table, body });
      if (table === LIST_RPC) {
        return new Response(JSON.stringify(storedScopes));
      }
      const counts = countsByScope[body?.p_scope_key ?? ""] ?? DEFAULT_COUNTS;
      return new Response(JSON.stringify([counts]));
    }),
  );
  return posts;
}

/** Extracts all request bodies sent to the prune RPC. */
export function getPruneCalls(posts: readonly RecordedPost[]): unknown[] {
  return posts
    .filter((post) => {
      return post.table === PRUNE_RPC;
    })
    .map((post) => {
      return post.body;
    });
}

/** Extracts request bodies sent to a pipeline execution RPC step. */
export function getExecutionBodies(
  posts: readonly RecordedPost[],
  step: "start" | "record_scope" | "finish",
): Array<Record<string, unknown>> {
  return posts
    .filter((post) => {
      return post.table === `rpc/rpc_pipeline_executions__${step}`;
    })
    .map((post) => {
      return post.body as Record<string, unknown>;
    });
}

/** Joins every argument recorded by the `Acclimate.log` spy. */
export function getCombinedLogs(): string {
  const logCalls = (Acclimate.log as unknown as { mock: { calls: unknown[] } })
    .mock.calls;
  return logCalls.flat().join("\n");
}
