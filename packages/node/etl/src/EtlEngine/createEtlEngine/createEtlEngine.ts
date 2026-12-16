import { randomUUID } from "node:crypto";
import { SYSTEM_CLOCK } from "@etl/EtlEngine/crawlMetrics/crawlMetrics";
import { getEtlStores } from "@etl/EtlEngine/createEtlEngine/getEtlStores";
import {
  buildCrawlTasks,
  createDriveIdLookup,
  runCrawlTasksInOrder,
} from "@etl/EtlEngine/createEtlEngine/runCrawlTasks";
import { EtlRunFailedError } from "@etl/EtlEngine/EtlRunFailedError";
import { EtlRunOptionsError } from "@etl/EtlEngine/EtlRunOptionsError";
import { ETL_SCOPE_KEY_PATTERN } from "@etl/EtlEngine/etlScopes";
import { createRunExecutionRecorder } from "@etl/EtlEngine/recordRunExecution/createRunExecutionRecorder";
import { resolveDriveScopes } from "@etl/EtlEngine/resolveDriveScopes/resolveDriveScopes";
import { selectRequestedScopes } from "@etl/EtlEngine/selectRequestedScopes/selectRequestedScopes";
import type { CrawlScopeResult } from "@etl/EtlEngine/crawlScope/crawlScope";
import type {
  EtlClock,
  EtlDriveScopes,
  EtlEngineConfig,
  EtlEngineInstance,
  EtlPipelineRunId,
  EtlRunMode,
  EtlRunOptions,
  EtlRunReport,
  EtlScope,
  EtlStores,
} from "@etl/EtlEngine/EtlEngine.types";
import type { RunExecutionRecorder } from "@etl/EtlEngine/recordRunExecution/createRunExecutionRecorder";
import type { ResolvedDrive } from "@etl/EtlEngine/resolveDriveScopes/resolveDriveScopes";

function _assertValidScopeOptions(options: {
  pipelineName: string;
  scopes: readonly string[] | undefined;
}): void {
  const { scopes } = options;
  if (scopes === undefined) {
    return;
  }
  const isValid =
    scopes.length > 0 &&
    scopes.every((scopeKey) => {
      return ETL_SCOPE_KEY_PATTERN.test(scopeKey);
    });
  if (!isValid) {
    throw new EtlRunOptionsError(
      `The ${options.pipelineName} pipeline got the scopes ${JSON.stringify(scopes)}, but scopes must be a non-empty list of scope keys such as format:csv.`,
    );
  }
}

function _assertCanRun<TDrive, TConnection, TScope extends EtlScope>(params: {
  config: EtlEngineConfig<TDrive, TConnection, TScope>;
  options: EtlRunOptions;
}): void {
  const { config, options } = params;
  if (options.mode === "incremental" && config.incremental === undefined) {
    throw new EtlRunOptionsError(
      `The ${config.name} pipeline does not support incremental runs.`,
    );
  }
  const hasWindow = options.since !== undefined || options.until !== undefined;
  if (hasWindow && config.incremental === undefined) {
    throw new EtlRunOptionsError(
      `The ${config.name} pipeline does not support --since or --until, because its sources carry no modification time.`,
    );
  }
  const { limit } = options;
  if (limit !== undefined && !(Number.isInteger(limit) && limit >= 0)) {
    throw new EtlRunOptionsError(
      `The ${config.name} pipeline got a limit of ${limit}, but a limit must be an integer of 0 or more.`,
    );
  }
  _assertValidScopeOptions({
    pipelineName: config.name,
    scopes: options.scopes,
  });
}

type _BuildRunReportArgs = {
  pipelineRunId: EtlPipelineRunId;
  mode: EtlRunMode;
  results: readonly CrawlScopeResult[];
  startedAt: Date;
  finishedAt: Date;
  setupMs: number;
};

function _buildRunReport(args: _BuildRunReportArgs): EtlRunReport {
  return {
    pipelineRunId: args.pipelineRunId,
    mode: args.mode,
    crawls: args.results.map((result) => {
      return result.report;
    }),
    startedAt: args.startedAt,
    finishedAt: args.finishedAt,
    setupMs: args.setupMs,
  };
}

/**
 * @throws EtlRunFailedError, carrying the report, when every crawl failed.
 */
function _throwWhenEveryCrawlFailed(options: {
  report: EtlRunReport;
  results: readonly CrawlScopeResult[];
}): void {
  const { results } = options;
  const isEveryCrawlFailed =
    results.length > 0 &&
    results.every((result) => {
      return result.report.status === "failed";
    });
  if (isEveryCrawlFailed) {
    throw new EtlRunFailedError({
      report: options.report,
      errors: results.map((result) => {
        return result.error;
      }),
    });
  }
}

/**
 * Lists the drives and their scopes, narrowed to the requested scopes.
 *
 * @throws Whatever `listDrives` throws.
 * @throws EtlRunOptionsError when no drive declares a requested scope.
 */
async function _listRequestedDrives<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(params: {
  config: EtlEngineConfig<TDrive, TConnection, TScope>;
  options: EtlRunOptions;
}): Promise<ReadonlyArray<ResolvedDrive<TDrive, TScope>>> {
  const { config } = params;
  return selectRequestedScopes({
    pipelineName: config.name,
    resolvedDrives: await resolveDriveScopes({
      config,
      drives: await config.listDrives(),
    }),
    requestedScopeKeys: params.options.scopes,
  });
}

type _RecordedRunArgs<TDrive, TConnection, TScope extends EtlScope> = Readonly<{
  config: EtlEngineConfig<TDrive, TConnection, TScope>;
  options: EtlRunOptions;
  stores: EtlStores;
  clock: EtlClock;
  pipelineRunId: EtlPipelineRunId;
  startedAt: Date;
  execution: RunExecutionRecorder;
}>;

async function _crawlResolvedDrives<
  TDrive,
  TConnection,
  TScope extends EtlScope,
>(
  options: _RecordedRunArgs<TDrive, TConnection, TScope> & {
    resolvedDrives: ReadonlyArray<ResolvedDrive<TDrive, TScope>>;
  },
): Promise<readonly CrawlScopeResult[]> {
  return runCrawlTasksInOrder({
    config: options.config,
    tasks: buildCrawlTasks(options.resolvedDrives),
    options: options.options,
    pipelineRunId: options.pipelineRunId,
    stores: options.stores,
    syncedAt: options.startedAt,
    clock: options.clock,
    lookupDriveId: createDriveIdLookup({
      config: options.config,
      stores: options.stores,
      clock: options.clock,
    }),
    onCrawled: options.execution.recordCrawl,
  });
}

/**
 * Lists drives and scopes, crawls them, and builds the report, recording
 * each crawl as it ends and the run's outcome before resolving or
 * rejecting.
 */
async function _runRecorded<TDrive, TConnection, TScope extends EtlScope>(
  args: _RecordedRunArgs<TDrive, TConnection, TScope>,
): Promise<EtlRunReport> {
  const { config, clock, execution } = args;
  const setupStartMs = clock.monotonicMs();
  let setupMs: number | undefined;
  try {
    const resolvedDrives = await _listRequestedDrives({
      config,
      options: args.options,
    });
    setupMs = Math.round(clock.monotonicMs() - setupStartMs);
    const results = await _crawlResolvedDrives({ ...args, resolvedDrives });
    const report = _buildRunReport({
      pipelineRunId: args.pipelineRunId,
      mode: args.options.mode,
      results,
      startedAt: args.startedAt,
      finishedAt: clock.now(),
      setupMs,
    });
    await execution.finishWithReport(report);
    _throwWhenEveryCrawlFailed({ report, results });
    return report;
  } catch (error: unknown) {
    // A no-op when the report was already recorded.
    // A run that failed while listing drives or scopes spent all of its
    // time so far on setup.
    await execution.finishWithError({
      error,
      finishedAt: clock.now(),
      setupMs: setupMs ?? Math.round(clock.monotonicMs() - setupStartMs),
    });
    throw error;
  }
}

async function _listLiveScopes<TDrive, TConnection, TScope extends EtlScope>(
  config: EtlEngineConfig<TDrive, TConnection, TScope>,
): Promise<readonly EtlDriveScopes[]> {
  const resolvedDrives = await resolveDriveScopes({
    config,
    drives: await config.listDrives(),
  });
  return resolvedDrives.map((resolved) => {
    if (!resolved.isResolved) {
      throw new Error(
        `The ${config.name} pipeline could not list the scopes of drive ${resolved.driveKey}.`,
        { cause: resolved.error },
      );
    }
    return {
      driveKey: resolved.driveKey,
      scopeKeys: resolved.scopes.map((scope) => {
        return scope.key;
      }),
    };
  });
}

/**
 * Creates one pipeline's engine. `run()` crawls every scope of every drive,
 * in `listDrives` and then `listScopes` order, one page at a time, and loads
 * each page into the configured listings table and bucket before fetching
 * the next. A failed crawl is reported and the next one still runs.
 * Each run with an invocation and an execution store is recorded: its
 * start, each crawl as it ends, and its outcome. Recording never fails a
 * run.
 * `EtlEngineInstance` lists when `run()` and `listScopes()` reject. See the
 * package README for the output contract and run modes.
 *
 * @param config - The pipeline's drives, scopes, extract, transform, and
 * output.
 * @returns The engine.
 */
export function createEtlEngine<
  TDrive,
  TConnection,
  TScope extends EtlScope = EtlScope,
>(config: EtlEngineConfig<TDrive, TConnection, TScope>): EtlEngineInstance {
  return {
    run: async (options) => {
      _assertCanRun({ config, options });
      const stores = getEtlStores(config);
      const clock = config.clock ?? SYSTEM_CLOCK;
      const pipelineRunId = randomUUID() as EtlPipelineRunId;
      const startedAt = clock.now();
      const execution = createRunExecutionRecorder({
        store: stores.executions,
        pipelineName: config.name,
        pipelineRunId,
        options,
        startedAt,
        clock,
      });
      await execution.start();
      return _runRecorded({
        config,
        options,
        stores,
        clock,
        pipelineRunId,
        startedAt,
        execution,
      });
    },
    listScopes: () => {
      return _listLiveScopes(config);
    },
  };
}
