/** Shared report fixtures and fetch helpers for `RunPipelineCli` tests. */

import { Acclimate } from "@avandar/acclimate";
import { vi } from "vitest";

/** Successful run report payload returned by fake server and local runs. */
export const REPORT = {
  /** Pipeline run ID used by the run pipeline CLI test assertions. */
  pipelineRunId: "00000000-0000-4000-8000-000000000001",
  /** Mode used by the run pipeline CLI test assertions. */
  mode: "full",
  /** Crawls used by the run pipeline CLI test assertions. */
  crawls: [
    {
      driveKey: "https://data.cityofnewyork.us",
      scopeKey: "all",
      window: {},
      connectionsFetched: 2,
      relationsWritten: 2,
      relationsUnchanged: 0,
      newestTimestamp: "2026-10-20T12:00:00.000Z",
      status: "ok",
    },
  ],
};

/** A report where every drive failed, as an all-failed run sends it. */
export const FAILED_REPORT = {
  ...REPORT,
  /** Crawls used by the run pipeline CLI test assertions. */
  crawls: [
    {
      ...REPORT.crawls[0],
      status: "failed",
      error: "HTTP GET request failed with status 429.",
    },
  ],
};

/** Argument tuple recorded by `mockPipelineFetch`. */
export type FetchCall = readonly [
  input: string,
  init?:
    | {
        method?: string;
        headers?: Record<string, string>;
        body?: string;
      }
    | undefined,
];

/** Typed `fetch` stub exposing recorded call tuples. */
export type FetchMock = ((
  input: string,
  init?: FetchCall[1],
) => Promise<Response>) & {
  mock: { calls: FetchCall[] };
};

/** Stubs global `fetch` for pipeline server HTTP tests. */
export function mockPipelineFetch(
  impl: (input: string, init?: FetchCall[1]) => Promise<Response>,
): FetchMock {
  const fetchMock = vi.fn(impl) as unknown as FetchMock;
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Joins every argument recorded by the `Acclimate.log` spy. */
export function getCombinedLogs(): string {
  const logCalls = (Acclimate.log as unknown as { mock: { calls: unknown[] } })
    .mock.calls;
  return logCalls.flat().join("\n");
}
