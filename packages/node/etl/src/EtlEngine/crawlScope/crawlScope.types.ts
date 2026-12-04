import type { CrawlCheckpoint } from "@etl/EtlEngine/crawlCheckpoint/crawlCheckpoint";
import type { CrawlMetricsRecorder } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import type {
  EtlClock,
  EtlCrawlMetrics,
  EtlCrawlReport,
  EtlEngineConfig,
  EtlPipelineRunId,
  EtlRunOptions,
  EtlRunWindow,
  EtlScope,
  EtlStores,
} from "@etl/EtlEngine/EtlEngine.types";
import type { ConnectionSelectionState } from "@etl/EtlEngine/selectPageConnections/selectPageConnections";
import type {
  EtlWriteThrottleEvent,
  WriteThrottle,
} from "@etl/EtlEngine/writeThrottle/createWriteThrottle";

/** What one scope's crawl needs. */
export type CrawlScopeArgs<
  TDrive,
  TConnection,
  TScope extends EtlScope,
> = Readonly<{
  config: EtlEngineConfig<TDrive, TConnection, TScope>;
  drive: TDrive;
  driveKey: string;
  /** The drive's `data_catalog_drives.id`, or undefined with no store. */
  driveId: string | undefined;
  scope: TScope;
  options: EtlRunOptions;
  pipelineRunId: EtlPipelineRunId;
  stores: EtlStores;
  /**
   * How many more connections the run's limit allows. At 0 or below the
   * crawl is skipped.
   */
  remaining: number;
  syncedAt: Date;
  /** Dates the crawl and times its stages. */
  clock: EtlClock;
  /** Called after each page finishes loading, with that page's counts. */
  onPageLoaded?: (page: CrawledPageCounts) => void;
  /**
   * Called each time the crawl eases off the database, before it pauses:
   * after a slow write, or a transient failure it will retry.
   */
  onWriteThrottled?: (event: EtlWriteThrottleEvent) => void;
}>;

/** What one loaded page added to its crawl. */
export type CrawledPageCounts = Readonly<{
  connections: number;
  relations: number;
  /** Columns the page's relations declare. */
  columns: number;
}>;

/** One crawl's report, plus what the crawl threw when it failed. */
export type CrawlScopeResult = Readonly<{
  report: EtlCrawlReport;
  /**
   * What the crawl threw, kept whole so its class and stack survive. Only
   * meaningful when `report.status` is `failed`.
   */
  error?: unknown;
}>;

/**
 * How a crawl ended. A failure is its own variant, so a crawl that throws
 * `undefined` is still failed.
 */
export type CrawlOutcome =
  | Readonly<{ status: "ok" | "skipped" }>
  | Readonly<{ status: "failed"; error: unknown }>;

/** Internal arguments shared across page crawling helpers. */
export type CrawlPagesArgs<
  TDrive,
  TConnection,
  TScope extends EtlScope,
> = CrawlScopeArgs<TDrive, TConnection, TScope> &
  Readonly<{
    window: EtlRunWindow;
    /** The scope's checkpoint as the crawl found it. */
    startCheckpoint: CrawlCheckpoint | undefined;
    /** The crawl's metrics recorder. */
    metrics: CrawlMetricsRecorder;
    /** Paces the crawl's store requests and retries transient failures. */
    writeThrottle: WriteThrottle;
  }>;

/** Cumulative counts tracked across a scope crawl. */
export type CrawlCounts = Readonly<{
  connectionsFetched: number;
  relationsWritten: number;
  relationsUnchanged: number;
  newestTimestamp: Date | undefined;
}>;

/** Progress state carried from one crawled page to the next. */
export type CrawlProgress = CrawlCounts &
  Readonly<{
    selection: ConnectionSelectionState;
    checkpoint: CrawlCheckpoint | undefined;
  }>;

/** A page that finished loading, before the checkpoint moves past it. */
export type LoadedPage = Readonly<{
  progress: CrawlProgress;
  pageTimestamps: readonly Date[];
  pageCounts: CrawledPageCounts;
}>;

/** Arguments used to assemble a `CrawlScopeResult`. */
export type CrawlResultArgs = Readonly<{
  driveKey: string;
  scopeKey: string;
  window: EtlRunWindow;
  counts: CrawlCounts;
  outcome: CrawlOutcome;
  startedAt: Date;
  finishedAt: Date;
  checkpointBefore: Date | undefined;
  checkpointAfter: Date | undefined;
  metrics: EtlCrawlMetrics;
}>;
