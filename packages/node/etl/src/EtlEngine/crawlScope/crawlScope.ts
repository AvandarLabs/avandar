import {
  advanceCrawlCheckpoint,
  readCrawlStart,
} from "@etl/EtlEngine/crawlCheckpoint/crawlCheckpoint";
import { createCrawlMetricsRecorder } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import {
  buildCrawlResult,
  buildUncrawledCrawlResult,
  NO_CRAWL_COUNTS,
} from "@etl/EtlEngine/crawlScope/buildCrawlResult";
import { loadCrawledPage } from "@etl/EtlEngine/crawlScope/loadCrawledPage";
import { createWriteThrottle } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import type {
  CrawlCheckpoint,
  CrawlStart,
} from "@etl/EtlEngine/crawlCheckpoint/crawlCheckpoint";
import type { CrawlMetricsRecorder } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import type {
  CrawlOutcome,
  CrawlPagesArgs,
  CrawlProgress,
  CrawlScopeArgs,
  CrawlScopeResult,
} from "@etl/EtlEngine/crawlScope/crawlScope.types";
import type { EtlScope } from "@etl/EtlEngine/EtlEngine.types";
import type { WriteThrottle } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";

export { buildUncrawledCrawlResult } from "@etl/EtlEngine/crawlScope/buildCrawlResult";
export type {
  CrawledPageCounts,
  CrawlOutcome,
  CrawlScopeArgs,
  CrawlScopeResult,
} from "@etl/EtlEngine/crawlScope/crawlScope.types";

/**
 * The crawl's `pipelineMetrics` counters for its throttle: slow writes, waited
 * out transient failures, and the milliseconds it paused for either.
 */
const WRITE_SLOWDOWNS_METRIC = "etl.write_slowdowns";
const TRANSIENT_FAILURES_METRIC = "etl.transient_failures";
const THROTTLE_PAUSE_MS_METRIC = "etl.throttle_pause_ms";

function _createProgress(options: {
  remaining: number;
  checkpoint: CrawlCheckpoint | undefined;
}): CrawlProgress {
  return {
    ...NO_CRAWL_COUNTS,
    selection: {
      seenIds: new Set(),
      lastTimestamp: undefined,
      remaining: options.remaining,
    },
    checkpoint: options.checkpoint,
  };
}

/**
 * Reads the scope's checkpoint, and its window from it. Only a pipeline with
 * incremental config keeps checkpoints.
 */
function _readScopeStart<TDrive, TConnection, TScope extends EtlScope>(
  args: CrawlScopeArgs<TDrive, TConnection, TScope>,
): Promise<CrawlStart> {
  const { config } = args;
  return readCrawlStart({
    store:
      config.incremental === undefined ? undefined : args.stores.checkpoints,
    key: {
      pipelineName: config.name,
      driveKey: args.driveKey,
      scopeKey: args.scope.key,
    },
    options: args.options,
  });
}

/**
 * Yields the extract's pages, timing each wait for the next page as the
 * crawl's extract stage and counting the pages. Closes the extract's
 * iterator when the crawl stops early, as `for await` would.
 */
async function* _timePages<TConnection>(options: {
  pages: AsyncIterable<readonly TConnection[]>;
  metrics: CrawlMetricsRecorder;
}): AsyncGenerator<readonly TConnection[]> {
  const iterator = options.pages[Symbol.asyncIterator]();
  try {
    // Sequential on purpose: each `next()` is timed on its own, which a
    // `for await` over the extract cannot do.
    while (true) {
      const nextPage = await options.metrics.time("extractMs", () => {
        return iterator.next();
      });
      if (nextPage.done === true) {
        return;
      }
      options.metrics.count("pageCount", 1);
      yield nextPage.value;
    }
  } finally {
    await iterator.return?.();
  }
}

/** Starts the scope's extract, with each page's wait timed. */
function _extractTimedPages<TDrive, TConnection, TScope extends EtlScope>(
  args: CrawlPagesArgs<TDrive, TConnection, TScope>,
): AsyncGenerator<readonly TConnection[]> {
  return _timePages({
    pages: args.config.extract({
      drive: args.drive,
      scope: args.scope,
      window: args.window,
      pipelineRunId: args.pipelineRunId,
      metrics: args.metrics.pipelineMetrics,
    }),
    metrics: args.metrics,
  });
}

async function _crawlPages<TDrive, TConnection, TScope extends EtlScope>(
  args: CrawlPagesArgs<TDrive, TConnection, TScope>,
): Promise<Readonly<{ progress: CrawlProgress; outcome: CrawlOutcome }>> {
  let progress = _createProgress({
    remaining: args.remaining,
    checkpoint: args.startCheckpoint,
  });
  try {
    const pages = _extractTimedPages(args);
    // Sequential on purpose: each page is written, and the checkpoint moved
    // past it, before the next is fetched, so the listings table always
    // holds an oldest-first prefix of the scope up to the checkpoint. That
    // is what makes the checkpoint safe to resume from.
    for await (const page of pages) {
      const loaded = await loadCrawledPage({ ...args, page, progress });
      // Counted before the checkpoint write, so a failed write still
      // reports the page it loaded.
      progress = loaded.progress;
      args.onPageLoaded?.(loaded.pageCounts);
      // The page is loaded, so the checkpoint may move past it.
      const checkpoint = await args.metrics.time("checkpointWriteMs", () => {
        return args.writeThrottle.retryTransient(() => {
          return advanceCrawlCheckpoint({
            checkpoint: progress.checkpoint,
            pageTimestamps: loaded.pageTimestamps,
            syncedAt: args.syncedAt,
            pipelineRunId: args.pipelineRunId,
          });
        });
      });
      progress = { ...progress, checkpoint };
      if (progress.selection.remaining <= 0) {
        break;
      }
    }
    return { progress, outcome: { status: "ok" } };
  } catch (error: unknown) {
    return { progress, outcome: { status: "failed", error } };
  }
}

/**
 * The crawl's throttle, which counts each slow write, transient failure, and
 * pause in the crawl's metrics and reports it to `onWriteThrottled`.
 */
function _createCrawlThrottle<TDrive, TConnection, TScope extends EtlScope>({
  args,
  metrics,
}: {
  args: CrawlScopeArgs<TDrive, TConnection, TScope>;
  metrics: CrawlMetricsRecorder;
}): WriteThrottle {
  return createWriteThrottle({
    clock: args.clock,
    onEvent: (event) => {
      metrics.pipelineMetrics.increment(
        event.reason === "slow_write"
          ? WRITE_SLOWDOWNS_METRIC
          : TRANSIENT_FAILURES_METRIC,
      );
      metrics.pipelineMetrics.increment(
        THROTTLE_PAUSE_MS_METRIC,
        event.pauseMs,
      );
      args.onWriteThrottled?.(event);
    },
  });
}

/**
 * Reads the scope's checkpoint, timed as the crawl's setup, then crawls its
 * pages and builds the result with the crawl's metrics. One throttle paces
 * the whole crawl, so a slow database found on one page is eased off on the
 * next.
 *
 * @throws Only when the checkpoint cannot be read.
 */
async function _crawlFromStart<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(options: {
  args: CrawlScopeArgs<TDrive, TConnection, TScope>;
  startedAt: Date;
}): Promise<CrawlScopeResult> {
  const { args } = options;
  const metrics = createCrawlMetricsRecorder(args.clock);
  const writeThrottle = _createCrawlThrottle({ args, metrics });
  const start = await metrics.time("setupMs", () => {
    return writeThrottle.retryTransient(() => {
      return _readScopeStart(args);
    });
  });
  const { progress, outcome } = await _crawlPages({
    ...args,
    window: start.window,
    startCheckpoint: start.checkpoint,
    metrics,
    writeThrottle,
  });
  return buildCrawlResult({
    driveKey: args.driveKey,
    scopeKey: args.scope.key,
    window: start.window,
    counts: progress,
    outcome,
    startedAt: options.startedAt,
    finishedAt: args.clock.now(),
    checkpointBefore: start.checkpoint?.current,
    checkpointAfter: progress.checkpoint?.current,
    metrics: metrics.snapshot(progress),
  });
}

/**
 * Crawls one scope of one drive: reads the scope's checkpoint and window,
 * then fetches, transforms, and loads one page at a time until the source
 * runs out or the run's limit is reached, moving the checkpoint past each
 * loaded page. A crawl with no limit left is skipped without a request. A
 * failure never escapes: the crawl is reported `failed` with the counts of
 * what it wrote before the failure, and the result keeps what it threw.
 * Dates the crawl, times its stages, and reports its metrics.
 *
 * @returns The crawl's report and, when it failed, its error.
 */
export async function crawlScope<TDrive, TConnection, TScope extends EtlScope>(
  args: CrawlScopeArgs<TDrive, TConnection, TScope>,
): Promise<CrawlScopeResult> {
  const { driveKey, options, clock } = args;
  const scopeKey = args.scope.key;
  const startedAt = clock.now();
  if (args.remaining <= 0) {
    return buildUncrawledCrawlResult({
      driveKey,
      scopeKey,
      options,
      outcome: { status: "skipped" },
      startedAt,
      finishedAt: startedAt,
    });
  }
  try {
    return await _crawlFromStart({ args, startedAt });
  } catch (error: unknown) {
    // _crawlPages reports its own failures, so only reading the checkpoint
    // lands here.
    return buildUncrawledCrawlResult({
      driveKey,
      scopeKey,
      options,
      outcome: { status: "failed", error },
      startedAt,
      finishedAt: clock.now(),
    });
  }
}
