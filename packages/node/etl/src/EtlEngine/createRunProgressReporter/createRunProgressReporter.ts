import type { CrawledPageCounts } from "@etl/EtlEngine/crawlScope/crawlScope";
import type {
  EtlCrawlStatus,
  EtlRunProgress,
} from "@etl/EtlEngine/EtlEngine.types";
import type { EtlWriteThrottleEvent } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";

/** Which crawl a progress event is about. */
export type ProgressCrawl = Readonly<{
  driveKey: string;
  scopeKey: string;
  /** The crawl's 1-based position among the run's crawls. */
  crawlNumber: number;
}>;

/** Turns crawl milestones into `EtlRunProgress` events with run totals. */
export type RunProgressReporter = Readonly<{
  crawlStarted: (crawl: ProgressCrawl) => void;
  pageLoaded: (crawl: ProgressCrawl, page: CrawledPageCounts) => void;
  crawlFinished: (crawl: ProgressCrawl, status: EtlCrawlStatus) => void;
  writeThrottled: (
    crawl: ProgressCrawl,
    throttle: EtlWriteThrottleEvent,
  ) => void;
}>;

type _ProgressTotals = Readonly<{
  connectionsFetched: number;
  relationsTransformed: number;
  columnsFound: number;
}>;

/**
 * Totals before any page is loaded. Each page replaces the totals rather than
 * mutating them, so this object can be shared.
 */
const _NO_PROGRESS_TOTALS: _ProgressTotals = {
  connectionsFetched: 0,
  relationsTransformed: 0,
  columnsFound: 0,
};

function _addPageToTotals({
  totals,
  page,
}: {
  totals: _ProgressTotals;
  page: CrawledPageCounts;
}): _ProgressTotals {
  return {
    connectionsFetched: totals.connectionsFetched + page.connections,
    relationsTransformed: totals.relationsTransformed + page.relations,
    columnsFound: totals.columnsFound + page.columns,
  };
}

/**
 * Creates a reporter that adds each loaded page to the run's totals and
 * sends every milestone to `onProgress`. Without `onProgress` it does
 * nothing.
 *
 * @param options.onProgress - The run's progress callback, if any.
 * @param options.crawlCount - How many crawls the run has.
 * @param options.limit - The run's limit on connections, if any.
 * @returns The reporter.
 */
export function createRunProgressReporter(options: {
  onProgress: ((progress: EtlRunProgress) => void) | undefined;
  crawlCount: number;
  limit: number | undefined;
}): RunProgressReporter {
  const { onProgress } = options;
  let totals: _ProgressTotals = _NO_PROGRESS_TOTALS;
  const report = ({
    stage,
    crawl,
    details = {},
  }: {
    stage: EtlRunProgress["stage"];
    crawl: ProgressCrawl;
    details?: Pick<EtlRunProgress, "status" | "throttle">;
  }): void => {
    onProgress?.({
      stage,
      ...crawl,
      crawlCount: options.crawlCount,
      limit: options.limit,
      ...totals,
      ...(details.status === undefined ? {} : { status: details.status }),
      ...(details.throttle === undefined ? {} : { throttle: details.throttle }),
    });
  };
  return {
    crawlStarted: (crawl) => {
      report({ stage: "crawl_started", crawl });
    },
    pageLoaded: (crawl, page) => {
      totals = _addPageToTotals({ totals, page });
      report({ stage: "page_loaded", crawl });
    },
    crawlFinished: (crawl, status) => {
      report({ stage: "crawl_finished", crawl, details: { status } });
    },
    writeThrottled: (crawl, throttle) => {
      report({ stage: "write_throttled", crawl, details: { throttle } });
    },
  };
}
