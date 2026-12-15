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

type BuildUncrawledCrawlResultOptions = {
  driveKey: string;
  scopeKey: string;
  options: EtlRunOptions;
  outcome: CrawlOutcome;
  startedAt: Date;
  finishedAt: Date;
};

/**
 * The result for a crawl that never got as far as fetching a page: one
 * skipped for the limit, one whose checkpoint could not be read, or a drive
 * that failed before its scopes were known. It reports zero metrics.
 *
 * @param args.driveKey - The drive, or `listDrives[<index>]`.
 * @param args.scopeKey - The scope, or `ETL_UNLISTED_SCOPE_KEY`.
 * @param args.options - The run's options, for the reported window.
 * @param args.outcome - Skipped, or failed with what was thrown.
 * @param args.startedAt - When the crawl was reached.
 * @param args.finishedAt - When it was given up.
 * @returns The result, with zero counts.
 */
export function buildUncrawledCrawlResult(
  args: BuildUncrawledCrawlResultOptions,
): CrawlScopeResult {
  return buildCrawlResult({
    driveKey: args.driveKey,
    scopeKey: args.scopeKey,
    // With no checkpoint read, the window is the run's own bounds.
    window: resolveRunWindow({
      options: args.options,
      checkpoint: undefined,
    }),
    counts: NO_CRAWL_COUNTS,
    outcome: args.outcome,
    startedAt: args.startedAt,
    finishedAt: args.finishedAt,
    checkpointBefore: undefined,
    checkpointAfter: undefined,
    metrics: NO_CRAWL_METRICS,
  });
}
