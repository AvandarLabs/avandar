import { NO_CRAWL_METRICS } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import { resolveRunWindow } from "@etl/EtlEngine/resolveRunWindow/resolveRunWindow";
import type {
  CrawlCounts,
  CrawlOutcome,
  CrawlResultArgs,
  CrawlScopeResult,
} from "@etl/EtlEngine/crawlScope/crawlScope.types";
import type { EtlRunOptions } from "@etl/EtlEngine/EtlEngine.types";

/** Zero counts used when a crawl starts or never fetches a page. */
export const NO_CRAWL_COUNTS: CrawlCounts = {
  connectionsFetched: 0,
  relationsWritten: 0,
  relationsUnchanged: 0,
  newestTimestamp: undefined,
};

/** Builds a `CrawlScopeResult` from accumulated counts and final outcome. */
export function buildCrawlResult(args: CrawlResultArgs): CrawlScopeResult {
  const { counts, outcome } = args;
  const base = {
    driveKey: args.driveKey,
    scopeKey: args.scopeKey,
    window: args.window,
    connectionsFetched: counts.connectionsFetched,
    relationsWritten: counts.relationsWritten,
    relationsUnchanged: counts.relationsUnchanged,
    newestTimestamp: counts.newestTimestamp,
    startedAt: args.startedAt,
    finishedAt: args.finishedAt,
    checkpointBefore: args.checkpointBefore,
    checkpointAfter: args.checkpointAfter,
    metrics: args.metrics,
  };
  if (outcome.status !== "failed") {
    return { report: { ...base, status: outcome.status } };
  }
  const { error } = outcome;
  return {
    report: {
      ...base,
      status: "failed",
      error: error instanceof Error ? error.message : String(error),
    },
    error,
  };
}

/**
 * The result for a crawl that never got as far as fetching a page: one
 * skipped for the limit, one whose checkpoint could not be read, or a drive
 * that failed before its scopes were known. It reports zero metrics.
 *
 * @param params.driveKey - The drive, or `listDrives[<index>]`.
 * @param params.scopeKey - The scope, or `ETL_UNLISTED_SCOPE_KEY`.
 * @param params.options - The run's options, for the reported window.
 * @param params.outcome - Skipped, or failed with what was thrown.
 * @param params.startedAt - When the crawl was reached.
 * @param params.finishedAt - When it was given up.
 * @returns The result, with zero counts.
 */
export function buildUncrawledCrawlResult(params: {
  driveKey: string;
  scopeKey: string;
  options: EtlRunOptions;
  outcome: CrawlOutcome;
  startedAt: Date;
  finishedAt: Date;
}): CrawlScopeResult {
  return buildCrawlResult({
    driveKey: params.driveKey,
    scopeKey: params.scopeKey,
    // With no checkpoint read, the window is the run's own bounds.
    window: resolveRunWindow({
      options: params.options,
      checkpoint: undefined,
    }),
    counts: NO_CRAWL_COUNTS,
    outcome: params.outcome,
    startedAt: params.startedAt,
    finishedAt: params.finishedAt,
    checkpointBefore: undefined,
    checkpointAfter: undefined,
    metrics: NO_CRAWL_METRICS,
  });
}
