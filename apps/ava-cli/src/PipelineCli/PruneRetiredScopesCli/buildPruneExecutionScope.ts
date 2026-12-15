import { scopePruneCountsToDeletionCounts } from "@ava-cli/PipelineCli/scopePruneCounts/scopePruneCounts";
import {
  NO_DENOMINATORS,
  NO_STAGE_TIMINGS,
} from "@etl/stores/executionRecords/executionRecords";
import type { ScopePruneCounts } from "@ava-cli/PipelineCli/ResetPipelineCli/pipelineListingsRest";
import type {
  ExecutionScope,
  ExecutionScopeStatus,
} from "@etl/stores/ExecutionStore.types";

/**
 * One drive and scope of a prune, as its execution records it: the prune's
 * counts, with the zero timings and denominators of a step that crawled
 * nothing.
 *
 * @param options.status - `succeeded` for a pair pruned or dry-run, `skipped`
 * for one a declined prune left alone, `failed` for one whose prune threw.
 * @param options.error - Why a `failed` pair's prune threw.
 */
export function buildPruneExecutionScope(options: {
  driveKey: string;
  scopeKey: string;
  counts: ScopePruneCounts;
  status: ExecutionScopeStatus;
  error?: string;
  startedAt: Date;
  finishedAt: Date;
}): ExecutionScope {
  return {
    driveKey: options.driveKey,
    scopeKey: options.scopeKey,
    status: options.status,
    error: options.error,
    windowSince: undefined,
    windowUntil: undefined,
    checkpointBefore: undefined,
    checkpointAfter: undefined,
    startedAt: options.startedAt,
    finishedAt: options.finishedAt,
    timings: NO_STAGE_TIMINGS,
    denominators: NO_DENOMINATORS,
    deletions: scopePruneCountsToDeletionCounts(options.counts),
    pipelineMetrics: {},
  };
}
