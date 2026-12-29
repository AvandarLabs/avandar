import { promiseReduce } from "@avandar/utils";
import {
  buildUncrawledCrawlResult,
  crawlScope,
} from "@etl/EtlEngine/crawlScope/crawlScope";
import { createRunProgressReporter } from "@etl/EtlEngine/createRunProgressReporter/createRunProgressReporter";
import { ETL_UNLISTED_SCOPE_KEY } from "@etl/EtlEngine/etlScopes";
import { createWriteThrottle } from "@etl/EtlEngine/writeThrottle/createWriteThrottle";
import type { CrawlScopeResult } from "@etl/EtlEngine/crawlScope/crawlScope";
import type {
  ProgressCrawl,
  RunProgressReporter,
} from "@etl/EtlEngine/createRunProgressReporter/createRunProgressReporter";
import type {
  EtlClock,
  EtlCrawlReport,
  EtlEngineConfig,
  EtlPipelineRunId,
  EtlRunOptions,
  EtlScope,
  EtlStores,
} from "@etl/EtlEngine/EtlEngine.types";
import type { ResolvedDrive } from "@etl/EtlEngine/resolveDriveScopes/resolveDriveScopes";

/** One crawl to run, or a drive that failed before its scopes were known. */
export type CrawlTask<TDrive, TScope extends EtlScope> =
  | Readonly<{ isListed: true; drive: TDrive; driveKey: string; scope: TScope }>
  | Readonly<{ isListed: false; driveKey: string; error: unknown }>;

/** Arguments for executing ordered crawl tasks across drives and scopes. */
export type CrawlTasksArgs<
  TDrive,
  TConnection,
  TScope extends EtlScope,
> = Readonly<{
  config: EtlEngineConfig<TDrive, TConnection, TScope>;
  tasks: ReadonlyArray<CrawlTask<TDrive, TScope>>;
  options: EtlRunOptions;
  pipelineRunId: EtlPipelineRunId;
  stores: EtlStores;
  syncedAt: Date;
  clock: EtlClock;
  /**
   * The drive's id in the drives table, written the first time the run
   * reaches the drive, or `undefined` when there is no drives store.
   */
  lookupDriveId: (
    drive: TDrive,
    driveKey: string,
  ) => Promise<string | undefined>;
  /** Called as each crawl ends, in crawl order. */
  onCrawled: (crawl: EtlCrawlReport) => Promise<void>;
}>;

/** Expands resolved drives into an ordered list of crawl tasks. */
export function buildCrawlTasks<TDrive, TScope extends EtlScope>(
  resolvedDrives: ReadonlyArray<ResolvedDrive<TDrive, TScope>>,
): Array<CrawlTask<TDrive, TScope>> {
  type Tasks = Array<CrawlTask<TDrive, TScope>>;
  return resolvedDrives.flatMap((resolved): Tasks => {
    if (!resolved.isResolved) {
      return [
        { isListed: false, driveKey: resolved.driveKey, error: resolved.error },
      ];
    }
    return resolved.scopes.map((scope) => {
      return {
        isListed: true,
        drive: resolved.drive,
        driveKey: resolved.driveKey,
        scope,
      };
    });
  });
}

/**
 * Looks up a drive's id, writing its row the first time the run reaches it.
 * A write that fails transiently is retried as a crawl's requests are (see
 * `createWriteThrottle`). A write that still fails is not remembered, so the
 * drive's next scope tries again. Returns `undefined` when there is no
 * drives store.
 */
export function createDriveIdLookup<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(options: {
  config: EtlEngineConfig<TDrive, TConnection, TScope>;
  stores: EtlStores;
  clock: EtlClock;
}): (drive: TDrive, driveKey: string) => Promise<string | undefined> {
  const idsByDriveKey = new Map<string, string>();
  return async (drive, driveKey) => {
    const { drives } = options.stores;
    if (drives === undefined) {
      return undefined;
    }
    const knownId = idsByDriveKey.get(driveKey);
    if (knownId !== undefined) {
      return knownId;
    }
    const id = await createWriteThrottle({
      clock: options.clock,
    }).retryTransient(() => {
      return drives.upsert({
        pipelineName: options.config.name,
        driveKey,
        organizationLabels:
          options.config.describeDrive?.(drive).organizationLabels ?? {},
      });
    });
    idsByDriveKey.set(driveKey, id);
    return id;
  };
}

type RunCrawlTaskArgs<
  TDrive,
  TConnection,
  TScope extends EtlScope,
> = CrawlTasksArgs<TDrive, TConnection, TScope> &
  Readonly<{
    task: CrawlTask<TDrive, TScope>;
    remaining: number;
    progress: RunProgressReporter;
    progressCrawl: ProgressCrawl;
  }>;

type _BuildFailedUncrawledResultOptions = {
  driveKey: string;
  scopeKey: string;
  runOptions: EtlRunOptions;
  clock: EtlClock;
  error: unknown;
};

function _buildFailedUncrawledResult(
  options: _BuildFailedUncrawledResultOptions,
): CrawlScopeResult {
  return buildUncrawledCrawlResult({
    driveKey: options.driveKey,
    scopeKey: options.scopeKey,
    options: options.runOptions,
    outcome: { status: "failed", error: options.error },
    startedAt: options.clock.now(),
    finishedAt: options.clock.now(),
  });
}

async function _getDriveIdOrFailure<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(
  args: CrawlTasksArgs<TDrive, TConnection, TScope> &
    Readonly<{
      task: Extract<CrawlTask<TDrive, TScope>, { isListed: true }>;
      remaining: number;
    }>,
): Promise<
  | Readonly<{ driveId: string | undefined }>
  | Readonly<{ failure: CrawlScopeResult }>
> {
  const { task } = args;
  if (args.remaining <= 0) {
    return { driveId: undefined };
  }
  try {
    return { driveId: await args.lookupDriveId(task.drive, task.driveKey) };
  } catch (error: unknown) {
    return {
      failure: _buildFailedUncrawledResult({
        driveKey: task.driveKey,
        scopeKey: task.scope.key,
        runOptions: args.options,
        clock: args.clock,
        error,
      }),
    };
  }
}

async function _runCrawlTask<TDrive, TConnection, TScope extends EtlScope>(
  args: RunCrawlTaskArgs<TDrive, TConnection, TScope>,
): Promise<CrawlScopeResult> {
  const { task, progress, progressCrawl } = args;
  if (!task.isListed) {
    return _buildFailedUncrawledResult({
      driveKey: task.driveKey,
      scopeKey: ETL_UNLISTED_SCOPE_KEY,
      runOptions: args.options,
      clock: args.clock,
      error: task.error,
    });
  }
  const driveLookup = await _getDriveIdOrFailure({ ...args, task });
  if ("failure" in driveLookup) {
    return driveLookup.failure;
  }
  // A crawl with no limit left is skipped at once, so it only finishes.
  if (args.remaining > 0) {
    progress.crawlStarted(progressCrawl);
  }
  return crawlScope({
    config: args.config,
    drive: task.drive,
    driveKey: task.driveKey,
    driveId: driveLookup.driveId,
    scope: task.scope,
    options: args.options,
    pipelineRunId: args.pipelineRunId,
    stores: args.stores,
    remaining: args.remaining,
    syncedAt: args.syncedAt,
    clock: args.clock,
    onPageLoaded: (page) => {
      progress.pageLoaded(progressCrawl, page);
    },
    onWriteThrottled: (ev) => {
      progress.writeThrottled(progressCrawl, ev);
    },
  });
}

function _buildProgressCrawl<TDrive, TScope extends EtlScope>({
  task,
  crawlNumber,
}: {
  task: CrawlTask<TDrive, TScope>;
  crawlNumber: number;
}): ProgressCrawl {
  return {
    driveKey: task.driveKey,
    scopeKey: task.isListed ? task.scope.key : ETL_UNLISTED_SCOPE_KEY,
    crawlNumber,
  };
}

/** Runs crawl tasks sequentially in drive/scope order, tracking limit left. */
export async function runCrawlTasksInOrder<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(
  args: CrawlTasksArgs<TDrive, TConnection, TScope>,
): Promise<readonly CrawlScopeResult[]> {
  const limit = args.options.limit ?? Number.POSITIVE_INFINITY;
  const progress = createRunProgressReporter({
    onProgress: args.options.onProgress,
    crawlCount: args.tasks.length,
    limit: args.options.limit,
  });
  // Sequential on purpose: crawls run one after another, drive by drive and
  // scope by scope, and each crawl's remaining limit depends on how many
  // connections the crawls before it fetched.
  return promiseReduce<CrawlTask<TDrive, TScope>, readonly CrawlScopeResult[]>(
    args.tasks,
    async (results, task) => {
      const fetched = results.reduce((sum, { report }) => {
        return sum + report.connectionsFetched;
      }, 0);
      const progressCrawl = _buildProgressCrawl({
        task,
        crawlNumber: results.length + 1,
      });
      const result = await _runCrawlTask({
        ...args,
        task,
        remaining: limit - fetched,
        progress,
        progressCrawl,
      });
      progress.crawlFinished(progressCrawl, result.report.status);
      // Recorded as each crawl ends, so a long run's progress is visible
      // and a crash keeps the crawls that finished.
      await args.onCrawled(result.report);
      return [...results, result];
    },
    [],
  );
}
